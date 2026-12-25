'use server';

import { redirect } from 'next/navigation';
import type { SiteSettings } from '@/lib/api-types';
import { checkText } from '@/lib/content-actions';
import { callAsAccount } from '@/lib/session';
import { FIGURES } from '../actions/figures';
import { ROLE_FUNCTIONS, type SettingsField, type SettingsFormState } from './fields';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_URL_LENGTH = 300;
const ORGANIZATION = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_ORGANIZATION_LENGTH = 120;

const INVALID_EMAIL = 'Cette adresse n’est pas valide. Exemple\u00a0: contact@exemple.fr';

const NETWORKS = [
  ['facebookUrl', 'facebook.com', 'https://www.facebook.com/nom-de-la-page'],
  ['instagramUrl', 'instagram.com', 'https://www.instagram.com/nom-du-compte'],
  ['linkedinUrl', 'linkedin.com', 'https://www.linkedin.com/company/nom-de-la-page'],
] as const;

/** People paste the whole address of the association's page: only its name is kept. */
function organizationOf(text: string): string {
  const parts = text.split('/').filter(Boolean);
  const after = parts.indexOf('associations');
  return (after >= 0 ? parts[after + 1] : parts.at(-1))?.toLowerCase() ?? '';
}

function readForm(form: FormData): SettingsFormState & { settings: SiteSettings } {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const fields: SettingsField[] = [
    'contactEmail',
    'facebookUrl',
    'instagramUrl',
    'linkedinUrl',
    'helloAssoOrganization',
    'membersChannelUrl',
    ...ROLE_FUNCTIONS.map((held) => `role${held}` as const),
    ...FIGURES.flatMap((n) => [`figure${n}Value`, `figure${n}Label`, `figure${n}SubLabel`] as const),
  ];
  const values = Object.fromEntries(fields.map((field) => [field, read(field)])) as SettingsFormState['values'];
  const errors: SettingsFormState['errors'] = {};
  const isEmail = (text: string) => EMAIL.test(text) && text.length <= MAX_EMAIL_LENGTH;

  if (values.contactEmail && !isEmail(values.contactEmail)) errors.contactEmail = INVALID_EMAIL;
  for (const held of ROLE_FUNCTIONS) {
    const email = values[`role${held}`];
    if (email && !isEmail(email)) errors[`role${held}`] = INVALID_EMAIL;
  }
  for (const [field, host, example] of NETWORKS) {
    const url = values[field];
    const pattern = new RegExp(`^https://(www\\.)?${host.replace('.', '\\.')}/\\S+$`);
    if (url && (!pattern.test(url) || url.length > MAX_URL_LENGTH)) {
      errors[field] = `Collez l’adresse de la page, qui commence par https://. Exemple\u00a0: ${example}`;
    }
  }
  const organization = organizationOf(values.helloAssoOrganization);
  if (organization && (!ORGANIZATION.test(organization) || organization.length > MAX_ORGANIZATION_LENGTH)) {
    errors.helloAssoOrganization =
      'Collez l’adresse de la page de l’association sur HelloAsso, ou son nom tel qu’il y apparaît. Exemple\u00a0: alpe-plaisance';
  }
  if (values.membersChannelUrl && (!/^https:\/\/\S+$/.test(values.membersChannelUrl) || values.membersChannelUrl.length > MAX_URL_LENGTH)) {
    errors.membersChannelUrl = 'Collez le lien d’invitation, qui commence par https://. Exemple\u00a0: https://chat.whatsapp.com/…';
  }
  for (const n of FIGURES) {
    const value = values[`figure${n}Value`];
    const label = values[`figure${n}Label`];
    const subLabel = values[`figure${n}SubLabel`];
    if (!value && !label && !subLabel) continue;
    const checked = {
      [`figure${n}Value`]: checkText(value, { maxLength: 20, required: true, label: 'la valeur, comme «\u00a0650\u00a0»' }),
      [`figure${n}Label`]: checkText(label, { maxLength: 60, required: true, label: 'le libellé, comme «\u00a0familles adhérentes\u00a0»' }),
      [`figure${n}SubLabel`]: checkText(subLabel, { maxLength: 80, label: 'le sous-libellé' }),
    };
    for (const [field, error] of Object.entries(checked)) {
      if (error) errors[field as SettingsField] = error;
    }
  }

  return {
    values,
    errors,
    settings: {
      contactEmail: values.contactEmail.toLowerCase() || null,
      roleEmails: Object.fromEntries(
        ROLE_FUNCTIONS.filter((held) => values[`role${held}`]).map((held) => [held, values[`role${held}`].toLowerCase()]),
      ),
      keyFigures: FIGURES.filter((n) => values[`figure${n}Value`]).map((n) => ({
        value: values[`figure${n}Value`],
        label: values[`figure${n}Label`],
        subLabel: values[`figure${n}SubLabel`] || null,
      })),
      facebookUrl: values.facebookUrl || null,
      instagramUrl: values.instagramUrl || null,
      linkedinUrl: values.linkedinUrl || null,
      helloAssoOrganization: organization || null,
      membersChannelUrl: values.membersChannelUrl || null,
    },
  };
}

export async function updateSettings(_previous: SettingsFormState | null, form: FormData): Promise<SettingsFormState> {
  const { values, errors, settings } = readForm(form);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<SiteSettings>('/api/settings', { method: 'PATCH', body: settings });
  if (!result.ok) {
    return { values, errors: { form: 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.' } };
  }
  redirect('/admin/reglages?fait=reglages-modifies');
}
