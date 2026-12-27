'use server';

import { redirect } from 'next/navigation';
import type { RedirectRecord } from '@/lib/api-types';
import { refreshRedirects } from '@/lib/redirects';
import { callAsAccount } from '@/lib/session';

const SCREEN = '/admin/redirections';
const MAX_ADDRESS_LENGTH = 2000;

export interface RedirectFormState {
  values: { source: string; target: string; permanent: string };
  errors: Partial<Record<'source' | 'target' | 'form', string>>;
}

/** What the API refuses, said on the field it concerns. */
const REFUSALS: Record<string, [field: 'source' | 'target', text: string]> = {
  invalid_source: ['source', 'Saisissez le chemin de l’ancienne adresse. Exemple\u00a0: /lassociation/lequipe-alpe/'],
  reserved_source: ['source', 'L’accueil, /connexion, /mon-compte, /ma-famille et les adresses sous /admin, /api et /_next ne se redirigent pas.'],
  source_taken: ['source', 'Cette ancienne adresse est déjà redirigée\u00a0: modifiez plutôt sa redirection.'],
  source_is_target: ['source', 'Une redirection mène déjà à cette adresse\u00a0: modifiez plutôt celle-là.'],
  invalid_target: ['target', 'Saisissez un chemin du site, comme /association, ou une adresse en https://.'],
  insecure_target: ['target', 'Une adresse d’un autre site doit commencer par https://.'],
  target_is_source: ['target', 'Cette destination est elle-même redirigée\u00a0: indiquez sa destination finale.'],
};

function readForm(form: FormData): RedirectFormState {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values = { source: read('source'), target: read('target'), permanent: read('permanent') };
  return {
    values,
    errors: {
      ...((!values.source || values.source.length > MAX_ADDRESS_LENGTH) && {
        source: 'Saisissez l’ancienne adresse. Exemple\u00a0: /lassociation/lequipe-alpe/',
      }),
      ...((!values.target || values.target.length > MAX_ADDRESS_LENGTH) && {
        target: 'Saisissez la destination. Exemple\u00a0: /association/equipe',
      }),
    },
  };
}

async function save(method: 'POST' | 'PATCH', path: `/api/${string}`, done: string, form: FormData) {
  const { values, errors } = readForm(form);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<RedirectRecord>(path, {
    method,
    body: { source: values.source, target: values.target, permanent: values.permanent !== 'false' },
  });
  if (result.ok) {
    refreshRedirects();
    redirect(`${SCREEN}?fait=${done}`);
  }
  const refusal = REFUSALS[result.error];
  return {
    values,
    errors: refusal
      ? { [refusal[0]]: refusal[1] }
      : { form: 'Le site n’a pas accepté cette redirection. Vérifiez chaque champ.' },
  };
}

export async function createRedirect(_previous: RedirectFormState | null, form: FormData) {
  return save('POST', '/api/redirects', 'redirection-creee', form);
}

export async function updateRedirect(id: string, _previous: RedirectFormState | null, form: FormData) {
  return save('PATCH', `/api/redirects/${encodeURIComponent(id)}`, 'redirection-modifiee', form);
}

export async function deleteRedirect(id: string): Promise<void> {
  const result = await callAsAccount(`/api/redirects/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (result.ok) {
    refreshRedirects();
    redirect(`${SCREEN}?fait=redirection-supprimee`);
  }
  redirect(`${SCREEN}/${encodeURIComponent(id)}?erreur=${result.error}`);
}
