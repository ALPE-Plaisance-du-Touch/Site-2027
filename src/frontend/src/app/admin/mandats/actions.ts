'use server';

import { redirect } from 'next/navigation';
import type { Guardian, Mandate } from '@/lib/api-types';
import { BODIES, FUNCTIONS } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';
import { teamPath } from './read';

// As the API allows them.
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_NOTES_LENGTH = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FUNCTIONS_OF_A_SCHOOL = new Set([
  'VICE_PRESIDENT_HIGH',
  'VICE_PRESIDENT_MIDDLE',
  'VICE_PRESIDENT_PRIMARY',
]);

const INVALID_EMAIL = 'Cette adresse n’est pas valide. Exemple\u00a0: prenom.nom@exemple.fr';
const REFUSED = 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.';

const PERSON_FIELDS = ['guardianId', 'firstName', 'lastName', 'email'] as const;
const MANDATE_FIELDS = [
  'function',
  'body',
  'schoolId',
  'functionEmail',
  'displayConsent',
  'photoId',
  'notes',
] as const;

type Field = (typeof PERSON_FIELDS)[number] | (typeof MANDATE_FIELDS)[number];

export interface MandateFormState {
  values: Record<Field, string>;
  errors: Partial<Record<Field | 'form', string>>;
}

export interface PersonFormState {
  values: { firstName: string; lastName: string; email: string };
  errors: { firstName?: string; lastName?: string; email?: string; form?: string };
}

function reader(form: FormData) {
  return (name: string) => String(form.get(name) ?? '').trim();
}

function checkPerson(
  values: PersonFormState['values'],
  errors: PersonFormState['errors'],
): void {
  if (!values.firstName || values.firstName.length > MAX_NAME_LENGTH) {
    errors.firstName = `Saisissez le prénom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (!values.lastName || values.lastName.length > MAX_NAME_LENGTH) {
    errors.lastName = `Saisissez le nom de famille, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (values.email && (!EMAIL.test(values.email) || values.email.length > MAX_EMAIL_LENGTH)) {
    errors.email = INVALID_EMAIL;
  }
}

function readMandateForm(form: FormData, isNew: boolean): MandateFormState {
  const read = reader(form);
  const values = Object.fromEntries(
    [...PERSON_FIELDS, ...MANDATE_FIELDS].map((field) => [field, read(field)]),
  ) as MandateFormState['values'];
  const errors: MandateFormState['errors'] = {};

  if (isNew && !values.guardianId) checkPerson(values, errors);
  if (!FUNCTIONS.has(values.function)) errors.function = 'Choisissez une fonction.';
  if (!BODIES.has(values.body)) errors.body = 'Choisissez une instance.';
  if (values.schoolId && !FUNCTIONS_OF_A_SCHOOL.has(values.function)) {
    errors.schoolId = 'Seule une vice-présidence concerne un établissement\u00a0: laissez «\u00a0Aucun\u00a0».';
  }
  if (
    values.functionEmail &&
    (!EMAIL.test(values.functionEmail) || values.functionEmail.length > MAX_EMAIL_LENGTH)
  ) {
    errors.functionEmail = INVALID_EMAIL;
  }
  if (values.notes.length > MAX_NOTES_LENGTH) {
    errors.notes = `${MAX_NOTES_LENGTH} caractères au plus.`;
  }
  return { values, errors };
}

/** The photo only from a form that offers it: the library is closed to a reader of the bureau. */
function settingsOf(values: MandateFormState['values'], form: FormData) {
  return {
    function: values.function,
    body: values.body,
    schoolId: values.schoolId || null,
    functionEmail: values.functionEmail.toLowerCase() || null,
    displayConsent: values.displayConsent === 'on',
    ...(form.has('photoId') && { photoId: values.photoId || null }),
    notes: values.notes || null,
  };
}

const MANDATE_REFUSALS: Record<string, [Field | 'form', string]> = {
  mandate_exists: ['function', 'Cette personne a déjà cette fonction cette année.'],
  school_not_allowed: ['schoolId', 'Seule une vice-présidence concerne un établissement.'],
  unknown_reference: ['form', 'La personne ou l’établissement n’existe plus. Rechargez la page.'],
  mandate_ended: ['form', 'Ce mandat a pris fin\u00a0: il ne peut plus être modifié.'],
  invalid_image: ['photoId', 'Cette image n’est plus dans la médiathèque. Choisissez-en une autre.'],
};

function refused(values: MandateFormState['values'], error: string): MandateFormState {
  const [field, message] = MANDATE_REFUSALS[error] ?? ['form', REFUSED];
  return { values, errors: { [field]: message } };
}

export async function createMandate(
  schoolYearId: string,
  _previous: MandateFormState | null,
  form: FormData,
): Promise<MandateFormState> {
  const { values, errors } = readMandateForm(form, true);
  if (Object.keys(errors).length > 0) return { values, errors };

  let { guardianId } = values;
  const isNewPerson = !guardianId;
  if (isNewPerson) {
    const person = await callAsAccount<Guardian>('/api/guardians', {
      method: 'POST',
      body: {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email.toLowerCase() || null,
      },
    });
    if (!person.ok) return { values, errors: { email: INVALID_EMAIL } };
    guardianId = person.data.id;
  }

  const result = await callAsAccount<Mandate>('/api/mandates', {
    method: 'POST',
    body: { schoolYearId, guardianId, ...settingsOf(values, form) },
  });
  if (result.ok) redirect(teamPath(schoolYearId, { fait: 'mandat-cree' }));
  // Nobody would find again a person created for nothing.
  if (isNewPerson) await callAsAccount(`/api/guardians/${guardianId}`, { method: 'DELETE' });
  return refused(values, result.error);
}

export async function updateMandate(
  mandate: { id: string; schoolYearId: string },
  _previous: MandateFormState | null,
  form: FormData,
): Promise<MandateFormState> {
  const { values, errors } = readMandateForm(form, false);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Mandate>(`/api/mandates/${encodeURIComponent(mandate.id)}`, {
    method: 'PATCH',
    body: settingsOf(values, form),
  });
  if (result.ok) redirect(teamPath(mandate.schoolYearId, { fait: 'mandat-modifie' }));
  return refused(values, result.error);
}

async function act(
  mandate: { id: string; schoolYearId: string },
  path: `/api/${string}`,
  request: { method: 'POST' | 'DELETE'; body?: object },
  done: string,
): Promise<never> {
  const result = await callAsAccount(path, request);
  redirect(teamPath(mandate.schoolYearId, result.ok ? { fait: done } : { erreur: result.error }));
}

export async function moveMandate(
  mandate: { id: string; schoolYearId: string },
  direction: 'up' | 'down',
): Promise<void> {
  const path = `/api/mandates/${encodeURIComponent(mandate.id)}/move` as const;
  await act(mandate, path, { method: 'POST', body: { direction } }, 'mandat-deplace');
}

export async function endMandate(mandate: { id: string; schoolYearId: string }): Promise<void> {
  const path = `/api/mandates/${encodeURIComponent(mandate.id)}/end` as const;
  await act(mandate, path, { method: 'POST' }, 'mandat-termine');
}

export async function deleteMandate(mandate: { id: string; schoolYearId: string }): Promise<void> {
  const path = `/api/mandates/${encodeURIComponent(mandate.id)}` as const;
  await act(mandate, path, { method: 'DELETE' }, 'mandat-supprime');
}

export async function renewTeam(schoolYearId: string): Promise<void> {
  const result = await callAsAccount('/api/mandates/renew', {
    method: 'POST',
    body: { schoolYearId },
  });
  const outcome = result.ok ? { fait: 'equipe-reconduite' } : { erreur: result.error };
  redirect(teamPath(schoolYearId, outcome));
}

export async function updatePerson(
  id: string,
  _previous: PersonFormState | null,
  form: FormData,
): Promise<PersonFormState> {
  const read = reader(form);
  const values = { firstName: read('firstName'), lastName: read('lastName'), email: read('email') };
  const errors: PersonFormState['errors'] = {};
  checkPerson(values, errors);
  if (Object.keys(errors).length > 0) return { values, errors };

  const key = encodeURIComponent(id);
  const result = await callAsAccount<Guardian>(`/api/guardians/${key}`, {
    method: 'PATCH',
    body: { ...values, email: values.email.toLowerCase() || null },
  });
  if (result.ok) redirect(`/admin/mandats/personnes/${key}?fait=personne-modifiee`);
  if (result.error === 'linked_to_account') {
    const form = 'Cette personne est liée à un compte\u00a0: seul un admin technique peut la modifier.';
    return { values, errors: { form } };
  }
  return { values, errors: { email: INVALID_EMAIL } };
}

export async function deletePerson(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/guardians/${key}`, { method: 'DELETE' });
  if (result.ok) redirect('/admin/mandats?fait=personne-supprimee');
  redirect(`/admin/mandats/personnes/${key}?erreur=${result.error}`);
}
