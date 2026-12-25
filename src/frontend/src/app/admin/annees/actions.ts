'use server';

import { redirect } from 'next/navigation';
import type { SchoolYear } from '@/lib/api-types';
import { parseEuros } from '@/lib/money';
import { callAsAccount } from '@/lib/session';

const PATH = '/admin/annees';

// As the API allows them.
const OLDEST_YEAR = 1987;
const NEWEST_YEAR = 2100;
const MAX_FEE_CENTS = 100_000;
const CAMPAIGN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_CAMPAIGN_LENGTH = 120;

export interface YearFormState {
  values: { firstYear: string; fee: string; campaign: string };
  errors: { firstYear?: string; fee?: string; campaign?: string; form?: string };
}

interface Settings {
  feeCents: number | null;
  helloAssoFormSlug: string | null;
}

function readForm(form: FormData, isNew: boolean): YearFormState & { settings: Settings } {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values = { firstYear: read('firstYear'), fee: read('fee'), campaign: read('campaign') };
  const firstYear = Number(values.firstYear);
  const feeCents = values.fee ? parseEuros(values.fee) : null;
  // People paste the whole address of the form: only its last part is kept.
  const campaign = values.campaign.split('/').filter(Boolean).at(-1)?.toLowerCase() ?? '';

  return {
    values,
    settings: { feeCents, helloAssoFormSlug: campaign || null },
    errors: {
      ...(isNew &&
        !(Number.isInteger(firstYear) && firstYear >= OLDEST_YEAR && firstYear <= NEWEST_YEAR) && {
          firstYear: `Saisissez l’année de la rentrée, entre ${OLDEST_YEAR} et ${NEWEST_YEAR}. Exemple\u00a0: 2027 pour 2027-2028.`,
        }),
      ...(values.fee &&
        (feeCents === null || feeCents > MAX_FEE_CENTS) && {
          fee: 'Saisissez un montant en euros, avec deux chiffres au plus après la virgule. Exemple\u00a0: 10,50',
        }),
      ...(campaign &&
        (!CAMPAIGN.test(campaign) || campaign.length > MAX_CAMPAIGN_LENGTH) && {
          campaign:
            'Recopiez la fin de l’adresse du formulaire HelloAsso\u00a0: des lettres sans accent, des chiffres et des tirets. Exemple\u00a0: adhesion-2027-2028',
        }),
    },
  };
}

async function save(
  method: 'POST' | 'PATCH',
  path: `/api/${string}`,
  done: string,
  form: FormData,
): Promise<YearFormState> {
  const isNew = method === 'POST';
  const { values, errors, settings } = readForm(form, isNew);
  if (Object.keys(errors).length > 0) return { values, errors };

  const body = isNew ? { firstYear: Number(values.firstYear), ...settings } : settings;
  const result = await callAsAccount<SchoolYear>(path, { method, body });
  if (result.ok) redirect(`${PATH}/${encodeURIComponent(result.data.id)}?fait=${done}`);
  if (result.error === 'year_taken') {
    return { values, errors: { firstYear: 'Cette année scolaire existe déjà.' } };
  }
  if (result.error === 'campaign_taken') {
    return { values, errors: { campaign: 'Une autre année utilise déjà cette campagne.' } };
  }
  return { values, errors: { form: 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.' } };
}

export async function createYear(_previous: YearFormState | null, form: FormData) {
  return save('POST', '/api/school-years', 'annee-creee', form);
}

export async function updateYear(id: string, _previous: YearFormState | null, form: FormData) {
  return save('PATCH', `/api/school-years/${encodeURIComponent(id)}`, 'annee-modifiee', form);
}

export async function deleteYear(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/school-years/${key}`, { method: 'DELETE' });
  if (result.ok) redirect(`${PATH}?fait=annee-supprimee`);
  redirect(`${PATH}/${key}?erreur=${result.error}`);
}
