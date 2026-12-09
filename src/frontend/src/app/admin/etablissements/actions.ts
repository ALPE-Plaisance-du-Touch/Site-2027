'use server';

import { redirect } from 'next/navigation';
import type { School } from '@/lib/api-types';
import { SCHOOL_TYPES } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';

const PATH = '/admin/etablissements';

// As the API allows them.
const MAX_NAME_LENGTH = 160;
const MAX_LINE_LENGTH = 200;
const MAX_TEXT_LENGTH = 500;
const MAX_PHONE_LENGTH = 30;
const MAX_EMAIL_LENGTH = 254;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PHONE = /^\s*\+?[0-9][0-9 .]*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REQUIRED = ['shortName', 'fullName', 'slug', 'type', 'town'] as const;
const OPTIONAL = [
  'attachedToId',
  'helloAssoLabel',
  'headName',
  'postalAddress',
  'phone',
  'email',
  'website',
  'hours',
  'size',
] as const;

type Field = (typeof REQUIRED)[number] | (typeof OPTIONAL)[number];

export interface SchoolFormState {
  values: Record<Field, string>;
  errors: Partial<Record<Field | 'form', string>>;
}

/** « Jacques Prévert » gives « jacques-prevert ». */
function slugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/-+$/, '');
}

function isWebsite(address: string): boolean {
  if (!/^https?:\/\/[^/\s]+/.test(address)) return false;
  try {
    return Boolean(new URL(address).hostname.includes('.'));
  } catch {
    return false;
  }
}

function tooLong(value: string, maxLength: number): boolean {
  return value.length > maxLength;
}

function readForm(form: FormData): SchoolFormState {
  const read = (name: Field) => String(form.get(name) ?? '').trim();
  const values = Object.fromEntries(
    [...REQUIRED, ...OPTIONAL].map((field) => [field, read(field)]),
  ) as SchoolFormState['values'];
  // Suggested from the short name when left empty.
  values.slug = values.slug.toLowerCase() || slugOf(values.shortName);

  const errors: SchoolFormState['errors'] = {};
  const check = (field: Field, isWrong: boolean, message: string) => {
    if (isWrong && !errors[field]) errors[field] = message;
  };
  check(
    'shortName',
    !values.shortName || tooLong(values.shortName, MAX_NAME_LENGTH),
    `Saisissez le nom court, en ${MAX_NAME_LENGTH} caractères au plus. Exemple : Jacques Prévert`,
  );
  check(
    'fullName',
    !values.fullName || tooLong(values.fullName, MAX_NAME_LENGTH),
    `Saisissez le nom complet, en ${MAX_NAME_LENGTH} caractères au plus. Exemple : École élémentaire Jacques Prévert`,
  );
  check(
    'slug',
    !SLUG.test(values.slug) || tooLong(values.slug, MAX_NAME_LENGTH),
    'Utilisez des lettres sans accent, des chiffres et des tirets. Exemple : jacques-prevert',
  );
  check('type', !SCHOOL_TYPES.has(values.type), 'Choisissez un type.');
  check(
    'town',
    !values.town || tooLong(values.town, MAX_LINE_LENGTH),
    `Saisissez la commune, en ${MAX_LINE_LENGTH} caractères au plus.`,
  );
  const lineTooLong = `${MAX_LINE_LENGTH} caractères au plus.`;
  const textTooLong = `${MAX_TEXT_LENGTH} caractères au plus.`;
  for (const field of ['helloAssoLabel', 'headName', 'size'] as const) {
    check(field, tooLong(values[field], MAX_LINE_LENGTH), lineTooLong);
  }
  for (const field of ['postalAddress', 'hours'] as const) {
    check(field, tooLong(values[field], MAX_TEXT_LENGTH), textTooLong);
  }
  check(
    'phone',
    Boolean(values.phone) && (!PHONE.test(values.phone) || tooLong(values.phone, MAX_PHONE_LENGTH)),
    'Saisissez des chiffres, avec des espaces ou des points si vous voulez. Exemple : 05 61 00 00 00',
  );
  check(
    'email',
    Boolean(values.email) && (!EMAIL.test(values.email) || tooLong(values.email, MAX_EMAIL_LENGTH)),
    'Cette adresse n’est pas valide. Exemple : ce.0310000a@ac-toulouse.fr',
  );
  check(
    'website',
    Boolean(values.website) &&
      (!isWebsite(values.website) || tooLong(values.website, MAX_LINE_LENGTH)),
    'Saisissez l’adresse complète, qui commence par https://. Exemple : https://www.exemple.fr',
  );
  return { values, errors };
}

/** What the API receives: an empty optional field is erased. */
function bodyOf(values: SchoolFormState['values']) {
  return Object.fromEntries([
    ...REQUIRED.map((field) => [field, values[field]]),
    ...OPTIONAL.map((field) => [field, values[field] || null]),
  ]);
}

const REFUSALS: Record<string, [Field, string]> = {
  slug_taken: ['slug', 'Un autre établissement utilise déjà cette adresse.'],
  label_taken: ['helloAssoLabel', 'Un autre établissement utilise déjà ce libellé.'],
  invalid_attachment: [
    'attachedToId',
    'Une école se rattache à un collège, un collège à un lycée, et un lycée à aucun établissement.',
  ],
  has_attached_schools: [
    'type',
    'Des établissements y sont rattachés : rattachez-les ailleurs avant de changer son type.',
  ],
  unknown_reference: ['attachedToId', 'Cet établissement n’existe plus. Choisissez-en un autre.'],
};

async function save(
  method: 'POST' | 'PATCH',
  path: `/api/${string}`,
  done: string,
  form: FormData,
): Promise<SchoolFormState> {
  const { values, errors } = readForm(form);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<School>(path, { method, body: bodyOf(values) });
  if (result.ok) redirect(`${PATH}/${encodeURIComponent(result.data.id)}?fait=${done}`);
  const [field, message] = REFUSALS[result.error] ?? [
    'form',
    'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.',
  ];
  return { values, errors: { [field]: message } };
}

export async function createSchool(_previous: SchoolFormState | null, form: FormData) {
  return save('POST', '/api/schools', 'etablissement-cree', form);
}

export async function updateSchool(id: string, _previous: SchoolFormState | null, form: FormData) {
  return save('PATCH', `/api/schools/${encodeURIComponent(id)}`, 'etablissement-modifie', form);
}

export async function setSchoolActive(id: string, active: boolean): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/schools/${key}`, { method: 'PATCH', body: { active } });
  const outcome = active ? 'etablissement-reactive' : 'etablissement-desactive';
  redirect(`${PATH}/${key}?${result.ok ? `fait=${outcome}` : `erreur=${result.error}`}`);
}

export async function deleteSchool(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/schools/${key}`, { method: 'DELETE' });
  if (result.ok) redirect(`${PATH}?fait=etablissement-supprime`);
  redirect(`${PATH}/${key}?erreur=${result.error}`);
}
