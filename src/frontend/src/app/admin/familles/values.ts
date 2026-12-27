import { CAREERS_FORUM } from '@/lib/labels';
import {
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_TEXT_LENGTH,
  type FamilyFormState,
  type ParentFormState,
} from './fields';

/** What the forms about a family and its parents send, checked before the API reads it. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID_EMAIL = 'Cette adresse n’est pas valide. Exemple\u00a0: camille.martin@exemple.fr';
export const INVALID_PHONE = 'Ce numéro n’est pas valide. Exemple\u00a0: 06 12 34 56 78';

export const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

export function checkFamily(values: FamilyFormState['values'], errors: FamilyFormState['errors']) {
  if (!values.name || values.name.length > MAX_NAME_LENGTH) {
    errors.name = `Saisissez le nom du foyer, en ${MAX_NAME_LENGTH} caractères au plus.`;
  }
  if (values.notes.length > MAX_NOTES_LENGTH) errors.notes = `${MAX_NOTES_LENGTH} caractères au plus.`;
}

export function readParent(form: FormData): ParentFormState['values'] {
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

export function checkParent(values: ParentFormState['values'], errors: ParentFormState['errors']) {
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
export const parentBody = (values: ParentFormState['values']) => ({
  firstName: values.firstName,
  lastName: values.lastName,
  email: values.email.toLowerCase() || null,
  phone: values.phone || null,
  occupation: values.occupation || null,
  careersForum: values.careersForum || null,
});
