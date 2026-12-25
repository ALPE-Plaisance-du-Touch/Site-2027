'use server';

import { redirect } from 'next/navigation';
import type { ChildFormState, ParentFormState } from '@/app/admin/familles/fields';
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH, MAX_PHONE_LENGTH, MAX_TEXT_LENGTH } from '@/app/admin/familles/fields';
import { OTHER_SCHOOL } from '@/app/admin/familles/read';
import { CAREERS_FORUM, SCHOOL_LEVELS } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';

const PATH = '/ma-famille';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REFUSED = 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.';
const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

function readParent(form: FormData): ParentFormState['values'] {
  const read = reader(form);
  return {
    firstName: read('firstName'),
    lastName: read('lastName'),
    email: read('email'),
    phone: read('phone'),
    occupation: read('occupation'),
    careersForum: read('careersForum'),
  };
}

function checkParent(values: ParentFormState['values']): ParentFormState['errors'] {
  const errors: ParentFormState['errors'] = {};
  if (!values.firstName || values.firstName.length > MAX_NAME_LENGTH) errors.firstName = `Saisissez le prénom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  if (!values.lastName || values.lastName.length > MAX_NAME_LENGTH) errors.lastName = `Saisissez le nom de famille, en ${MAX_NAME_LENGTH} caractères au plus.`;
  if (values.email && (values.email.length > MAX_EMAIL_LENGTH || !EMAIL.test(values.email))) errors.email = 'Cette adresse n’est pas valide. Exemple\u00a0: camille.martin@exemple.fr';
  if (values.phone.length > MAX_PHONE_LENGTH) errors.phone = 'Ce numéro n’est pas valide. Exemple\u00a0: 06 12 34 56 78';
  if (values.occupation.length > MAX_TEXT_LENGTH) errors.occupation = `${MAX_TEXT_LENGTH} caractères au plus.`;
  if (values.careersForum && !CAREERS_FORUM.has(values.careersForum)) errors.careersForum = 'Choisissez une valeur de la liste.';
  return errors;
}

const parentBody = (values: ParentFormState['values']) => ({
  firstName: values.firstName,
  lastName: values.lastName,
  email: values.email.toLowerCase() || null,
  phone: values.phone || null,
  occupation: values.occupation || null,
  careersForum: values.careersForum || null,
});

function parentRefusal(error: string): ParentFormState['errors'] {
  if (error === 'invalid_phone') return { phone: 'Ce numéro n’est pas valide. Exemple\u00a0: 06 12 34 56 78' };
  if (error === 'signs_in') return { email: 'Cette adresse sert à vous connecter\u00a0: écrivez à l’association pour la changer.' };
  return { form: REFUSED };
}

export async function updateMyParent(guardianId: string, _previous: ParentFormState | null, form: FormData): Promise<ParentFormState> {
  const values = readParent(form);
  const errors = checkParent(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount(`/api/my-family/guardians/${encodeURIComponent(guardianId)}`, { method: 'PATCH', body: parentBody(values) });
  if (result.ok) redirect(`${PATH}?fait=parent-modifie`);
  return { values, errors: parentRefusal(result.error) };
}

export async function addMyParent(_previous: ParentFormState | null, form: FormData): Promise<ParentFormState> {
  const values = readParent(form);
  const errors = checkParent(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount('/api/my-family/guardians', { method: 'POST', body: parentBody(values) });
  if (result.ok) redirect(`${PATH}?fait=parent-ajoute`);
  return { values, errors: parentRefusal(result.error) };
}

export async function inviteParent(guardianId: string): Promise<void> {
  const result = await callAsAccount(`/api/my-family/guardians/${encodeURIComponent(guardianId)}/invite`, { method: 'POST' });
  redirect(result.ok ? `${PATH}?fait=invitation-envoyee` : `${PATH}?erreur=${result.error}`);
}

function readChild(form: FormData): ChildFormState['values'] {
  const read = reader(form);
  return { school: read('school'), otherSchool: read('otherSchool'), level: read('level') };
}

function checkChild(values: ChildFormState['values']): ChildFormState['errors'] {
  const errors: ChildFormState['errors'] = {};
  if (!values.school) errors.school = 'Choisissez l’établissement, ou «\u00a0Autre établissement\u00a0».';
  if (values.school === OTHER_SCHOOL && !values.otherSchool) errors.otherSchool = 'Saisissez le nom de l’établissement.';
  if (values.otherSchool.length > MAX_TEXT_LENGTH) errors.otherSchool = `${MAX_TEXT_LENGTH} caractères au plus.`;
  if (values.level && !SCHOOL_LEVELS.has(values.level)) errors.level = 'Choisissez un niveau de la liste.';
  return errors;
}

const childBody = ({ school, otherSchool, level }: ChildFormState['values']) => ({
  schoolId: school === OTHER_SCHOOL ? null : school,
  otherSchool: school === OTHER_SCHOOL ? otherSchool : null,
  level: level || null,
});

export async function addMyChild(_previous: ChildFormState | null, form: FormData): Promise<ChildFormState> {
  const values = readChild(form);
  const errors = checkChild(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount('/api/my-family/children', { method: 'POST', body: childBody(values) });
  if (result.ok) redirect(`${PATH}?fait=enfant-ajoute`);
  return { values, errors: { school: 'Choisissez un établissement de la liste.' } };
}

export async function updateMyChild(childId: string, _previous: ChildFormState | null, form: FormData): Promise<ChildFormState> {
  const values = readChild(form);
  const errors = checkChild(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount(`/api/my-family/children/${encodeURIComponent(childId)}`, { method: 'PATCH', body: childBody(values) });
  if (result.ok) redirect(`${PATH}?fait=enfant-modifie`);
  return { values, errors: { school: 'Choisissez un établissement de la liste.' } };
}

export async function removeMyChild(childId: string): Promise<void> {
  const result = await callAsAccount(`/api/my-family/children/${encodeURIComponent(childId)}`, { method: 'DELETE' });
  redirect(result.ok ? `${PATH}?fait=enfant-retire` : `${PATH}?erreur=${result.error}`);
}
