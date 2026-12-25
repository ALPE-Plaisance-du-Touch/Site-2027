'use server';

import { redirect } from 'next/navigation';
import type { ElectoralList } from '@/lib/api-types';
import { CANDIDATE_ROLES, ELECTION_RESULTS, NAME_FORMATS, REPRESENTATIVES_SHOWN } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';
import {
  COUNT_FIELDS,
  MAX_ADDRESSES,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  type CandidateFormState,
  type PublicationFormState,
  type ResultsFormState,
} from './fields';
import { PATH, recordOf } from './read';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REFUSED = 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.';
const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

/** The bureau creates a school's list for a year. */
export async function createList(form: FormData): Promise<void> {
  const read = reader(form);
  const result = await callAsAccount<ElectoralList>('/api/elections', {
    method: 'POST',
    body: { schoolId: read('schoolId'), firstYear: Number(read('firstYear')) },
  });
  if (result.ok) redirect(`${recordOf(result.data.id)}?fait=liste-creee`);
  redirect(`${PATH}?annee=${read('firstYear')}&erreur=${result.error}`);
}

export async function updateResults(id: string, _previous: ResultsFormState | null, form: FormData): Promise<ResultsFormState> {
  const read = reader(form);
  const values = Object.fromEntries([...COUNT_FIELDS, 'turnoutPercent', 'notes'].map((name) => [name, read(name)])) as ResultsFormState['values'];
  const errors: ResultsFormState['errors'] = {};
  const body: Record<string, number | string | null> = {};
  for (const field of COUNT_FIELDS) {
    const value = values[field];
    if (value && !/^\d{1,6}$/.test(value)) errors[field] = 'Un nombre entier, ou rien s’il n’est pas connu.';
    body[field] = value ? Number(value) : null;
  }
  const turnout = values.turnoutPercent.replace(',', '.');
  if (turnout && !(/^\d{1,3}(\.\d{1,2})?$/.test(turnout) && Number(turnout) <= 100)) {
    errors.turnoutPercent = 'Un pourcentage entre 0 et 100. Exemple\u00a0: 32,5';
  }
  body.turnoutPercent = turnout ? Number(turnout) : null;
  if (values.notes.length > MAX_NOTES_LENGTH) errors.notes = `${MAX_NOTES_LENGTH} caractères au plus.`;
  body.notes = values.notes || null;
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/elections/${encodeURIComponent(id)}`, { method: 'PATCH', body });
  if (result.ok) redirect(`${recordOf(id)}?fait=liste-modifiee`);
  return { values, errors: { form: REFUSED } };
}

export async function updatePublication(id: string, _previous: PublicationFormState | null, form: FormData): Promise<PublicationFormState> {
  const read = reader(form);
  const values = { shown: read('shown'), nameFormat: read('nameFormat'), contactEmails: read('contactEmails') };
  const errors: PublicationFormState['errors'] = {};
  if (!REPRESENTATIVES_SHOWN.has(values.shown)) errors.shown = 'Choisissez ce que montre le site.';
  if (!NAME_FORMATS.has(values.nameFormat)) errors.nameFormat = 'Choisissez un format.';
  const addresses = values.contactEmails.split(/[\s;,]+/).filter(Boolean);
  if (addresses.length > MAX_ADDRESSES || addresses.some((address) => address.length > 254 || !EMAIL.test(address))) {
    errors.contactEmails = `Des adresses valides, ${MAX_ADDRESSES} au plus, séparées par des points-virgules. Exemple\u00a0: liste.daudet@exemple.fr`;
  }
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/elections/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { shown: values.shown, nameFormat: values.nameFormat, contactEmails: addresses },
  });
  if (result.ok) redirect(`${recordOf(id)}?fait=liste-modifiee`);
  return { values, errors: { form: REFUSED } };
}

function readCandidate(form: FormData): CandidateFormState['values'] {
  const read = reader(form);
  return {
    firstName: read('firstName'),
    lastName: read('lastName'),
    role: read('role'),
    result: read('result'),
    guardianId: read('guardianId'),
    notes: read('notes'),
  };
}

function checkCandidate(values: CandidateFormState['values']): CandidateFormState['errors'] {
  const errors: CandidateFormState['errors'] = {};
  if (!values.firstName || values.firstName.length > MAX_NAME_LENGTH) errors.firstName = `Saisissez le prénom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  if (!values.lastName || values.lastName.length > MAX_NAME_LENGTH) errors.lastName = `Saisissez le nom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  if (!CANDIDATE_ROLES.has(values.role)) errors.role = 'Choisissez un rôle.';
  if (values.result && !ELECTION_RESULTS.has(values.result)) errors.result = 'Choisissez un résultat de la liste.';
  if (values.notes.length > MAX_NOTES_LENGTH) errors.notes = `${MAX_NOTES_LENGTH} caractères au plus.`;
  return errors;
}

/** What the API takes of a candidate. The link to a person is sent only by a form that shows it. */
const candidateBody = (values: CandidateFormState['values'], form: FormData) => ({
  firstName: values.firstName,
  lastName: values.lastName,
  role: values.role,
  result: values.result || null,
  notes: values.notes || null,
  ...(form.has('guardianId') && { guardianId: values.guardianId || null }),
});

export async function addCandidate(listId: string, _previous: CandidateFormState | null, form: FormData): Promise<CandidateFormState> {
  const values = readCandidate(form);
  const errors = checkCandidate(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount(`/api/elections/${encodeURIComponent(listId)}/candidates`, {
    method: 'POST',
    body: candidateBody(values, form),
  });
  if (result.ok) redirect(`${recordOf(listId)}?fait=candidat-ajoute`);
  return { values, errors: { form: REFUSED } };
}

export async function updateCandidate(
  listId: string,
  candidateId: string,
  _previous: CandidateFormState | null,
  form: FormData,
): Promise<CandidateFormState> {
  const values = readCandidate(form);
  const errors = checkCandidate(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const path = `/api/elections/${encodeURIComponent(listId)}/candidates/${encodeURIComponent(candidateId)}` as const;
  const result = await callAsAccount(path, { method: 'PATCH', body: candidateBody(values, form) });
  if (result.ok) redirect(`${recordOf(listId)}?fait=candidat-modifie`);
  return { values, errors: { form: REFUSED } };
}

export async function removeCandidate(listId: string, candidateId: string): Promise<void> {
  const path = `/api/elections/${encodeURIComponent(listId)}/candidates/${encodeURIComponent(candidateId)}` as const;
  const result = await callAsAccount(path, { method: 'DELETE' });
  redirect(result.ok ? `${recordOf(listId)}?fait=candidat-retire` : `${recordOf(listId)}?erreur=${result.error}`);
}
