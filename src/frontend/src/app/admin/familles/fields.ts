/** The forms of a family's record: what they hold and how they say what is wrong. */

export interface FamilyFormState {
  values: { name: string; notes: string };
  errors: { name?: string; notes?: string; form?: string };
}

export type ParentField = 'firstName' | 'lastName' | 'email' | 'phone' | 'occupation' | 'careersForum';

export interface ParentFormState {
  values: Record<ParentField, string>;
  errors: Partial<Record<ParentField | 'form', string>>;
}

export interface ChildFormState {
  values: { school: string; otherSchool: string; level: string };
  errors: { school?: string; otherSchool?: string; level?: string; form?: string };
}

/** A new family: its name and its parent 1. */
export interface NewFamilyFormState {
  values: FamilyFormState['values'] & ParentFormState['values'];
  errors: FamilyFormState['errors'] & ParentFormState['errors'];
}

export const EMPTY_PARENT: ParentFormState['values'] = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  occupation: '',
  careersForum: '',
};

export const MAX_NAME_LENGTH = 80;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_PHONE_LENGTH = 30;
export const MAX_TEXT_LENGTH = 120;
export const MAX_NOTES_LENGTH = 5000;
