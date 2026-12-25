'use server';

import { redirect } from 'next/navigation';
import type { Family } from '@/lib/api-types';
import { CAREERS_FORUM, SCHOOL_LEVELS } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';
import {
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_TEXT_LENGTH,
  type ChildFormState,
  type FamilyFormState,
  type NewFamilyFormState,
  type ParentFormState,
} from './fields';
import { OTHER_SCHOOL, PATH } from './read';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID_EMAIL = 'Cette adresse n’est pas valide. Exemple\u00a0: camille.martin@exemple.fr';
const INVALID_PHONE = 'Ce numéro n’est pas valide. Exemple\u00a0: 06 12 34 56 78';
const LINKED =
  'Cette personne est liée à un compte\u00a0: seul un admin technique peut changer son nom ou son adresse.';
const REFUSED = 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.';

const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

const recordOf = (id: string, done: string) => `${PATH}/${encodeURIComponent(id)}?fait=${done}`;

function checkFamily(values: FamilyFormState['values'], errors: FamilyFormState['errors']) {
  if (!values.name || values.name.length > MAX_NAME_LENGTH) {
    errors.name = `Saisissez le nom du foyer, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (values.notes.length > MAX_NOTES_LENGTH) errors.notes = `${MAX_NOTES_LENGTH} caractères au plus.`;
}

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

function checkParent(values: ParentFormState['values'], errors: ParentFormState['errors']) {
  if (!values.firstName || values.firstName.length > MAX_NAME_LENGTH) {
    errors.firstName = `Saisissez le prénom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (!values.lastName || values.lastName.length > MAX_NAME_LENGTH) {
    errors.lastName = `Saisissez le nom de famille, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (values.email && (values.email.length > MAX_EMAIL_LENGTH || !EMAIL.test(values.email))) {
    errors.email = INVALID_EMAIL;
  }
  if (values.phone.length > MAX_PHONE_LENGTH) errors.phone = INVALID_PHONE;
  if (values.occupation.length > MAX_TEXT_LENGTH) errors.occupation = `${MAX_TEXT_LENGTH} caractères au plus.`;
  if (values.careersForum && !CAREERS_FORUM.has(values.careersForum)) errors.careersForum = 'Choisissez une valeur de la liste.';
}

/** What the API takes of a parent: empty fields cleared. */
const parentBody = (values: ParentFormState['values']) => ({
  firstName: values.firstName,
  lastName: values.lastName,
  email: values.email.toLowerCase() || null,
  phone: values.phone || null,
  occupation: values.occupation || null,
  careersForum: values.careersForum || null,
});

/** A refusal of the API, next to its field. */
function parentRefusal(error: string): ParentFormState['errors'] {
  if (error === 'invalid_phone') return { phone: INVALID_PHONE };
  if (error === 'linked_to_account') return { form: LINKED };
  if (error === 'family_full') return { form: 'Cette famille a déjà deux parents.' };
  return { form: REFUSED };
}

// ---------------------------------------------------------------------------------------------
// Families.
// ---------------------------------------------------------------------------------------------

export async function createFamily(_previous: NewFamilyFormState | null, form: FormData): Promise<NewFamilyFormState> {
  const read = reader(form);
  const parent = readParent(form);
  const values = { name: read('name') || parent.lastName, notes: read('notes'), ...parent };
  const errors: NewFamilyFormState['errors'] = {};
  checkFamily(values, errors);
  checkParent(parent, errors);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Family>('/api/families', {
    method: 'POST',
    body: { name: values.name, notes: values.notes || null, parent: parentBody(parent) },
  });
  if (result.ok) redirect(recordOf(result.data.id, 'famille-creee'));
  return { values, errors: parentRefusal(result.error) };
}

export async function updateFamily(id: string, _previous: FamilyFormState | null, form: FormData): Promise<FamilyFormState> {
  const read = reader(form);
  const values = { name: read('name'), notes: read('notes') };
  const errors: FamilyFormState['errors'] = {};
  checkFamily(values, errors);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/families/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { name: values.name, notes: values.notes || null },
  });
  if (result.ok) redirect(recordOf(id, 'famille-modifiee'));
  return { values, errors: { form: REFUSED } };
}

export async function deleteFamily(id: string): Promise<void> {
  const result = await callAsAccount(`/api/families/${encodeURIComponent(id)}`, { method: 'DELETE' });
  redirect(result.ok ? `${PATH}?fait=famille-supprimee` : `${PATH}/${encodeURIComponent(id)}?erreur=${result.error}`);
}

// ---------------------------------------------------------------------------------------------
// Parents.
// ---------------------------------------------------------------------------------------------

export async function addParent(familyId: string, _previous: ParentFormState | null, form: FormData): Promise<ParentFormState> {
  const values = readParent(form);
  const errors: ParentFormState['errors'] = {};
  checkParent(values, errors);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/families/${encodeURIComponent(familyId)}/guardians`, {
    method: 'POST',
    body: parentBody(values),
  });
  if (result.ok) redirect(recordOf(familyId, 'parent-ajoute'));
  return { values, errors: parentRefusal(result.error) };
}

export async function updateParent(
  familyId: string,
  guardianId: string,
  _previous: ParentFormState | null,
  form: FormData,
): Promise<ParentFormState> {
  const values = readParent(form);
  const errors: ParentFormState['errors'] = {};
  checkParent(values, errors);
  if (Object.keys(errors).length > 0) return { values, errors };

  const path = `/api/families/${encodeURIComponent(familyId)}/guardians/${encodeURIComponent(guardianId)}` as const;
  const result = await callAsAccount(path, { method: 'PATCH', body: parentBody(values) });
  if (result.ok) redirect(recordOf(familyId, 'parent-modifie'));
  return { values, errors: parentRefusal(result.error) };
}

export async function removeParent(familyId: string, guardianId: string): Promise<void> {
  const path = `/api/families/${encodeURIComponent(familyId)}/guardians/${encodeURIComponent(guardianId)}` as const;
  const result = await callAsAccount(path, { method: 'DELETE' });
  redirect(result.ok ? recordOf(familyId, 'parent-retire') : `${PATH}/${encodeURIComponent(familyId)}?erreur=${result.error}`);
}

// ---------------------------------------------------------------------------------------------
// Children.
// ---------------------------------------------------------------------------------------------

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

function childRefusal(error: string): ChildFormState['errors'] {
  if (error === 'unknown_school' || error === 'school_required') return { school: 'Choisissez un établissement de la liste.' };
  return { form: REFUSED };
}

export async function addChild(familyId: string, _previous: ChildFormState | null, form: FormData): Promise<ChildFormState> {
  const values = readChild(form);
  const errors = checkChild(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const result = await callAsAccount(`/api/families/${encodeURIComponent(familyId)}/children`, {
    method: 'POST',
    body: childBody(values),
  });
  if (result.ok) redirect(recordOf(familyId, 'enfant-ajoute'));
  return { values, errors: childRefusal(result.error) };
}

export async function updateChild(
  familyId: string,
  childId: string,
  _previous: ChildFormState | null,
  form: FormData,
): Promise<ChildFormState> {
  const values = readChild(form);
  const errors = checkChild(values);
  if (Object.keys(errors).length > 0) return { values, errors };
  const path = `/api/families/${encodeURIComponent(familyId)}/children/${encodeURIComponent(childId)}` as const;
  const result = await callAsAccount(path, { method: 'PATCH', body: childBody(values) });
  if (result.ok) redirect(recordOf(familyId, 'enfant-modifie'));
  return { values, errors: childRefusal(result.error) };
}

export async function removeChild(familyId: string, childId: string): Promise<void> {
  const path = `/api/families/${encodeURIComponent(familyId)}/children/${encodeURIComponent(childId)}` as const;
  const result = await callAsAccount(path, { method: 'DELETE' });
  redirect(result.ok ? recordOf(familyId, 'enfant-retire') : `${PATH}/${encodeURIComponent(familyId)}?erreur=${result.error}`);
}
