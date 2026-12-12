/** What the contact form sends, and how it says what is wrong. */

export type ContactField = 'subject' | 'name' | 'email' | 'message' | 'form';

export interface ContactFormState {
  values: Record<Exclude<ContactField, 'form'>, string>;
  errors: Partial<Record<ContactField, string>>;
}

/** The general topics, as the API names them. */
export const GENERAL_TOPICS = [
  ['ASSOCIATION', 'L’association'],
  ['MEMBERSHIP', 'L’adhésion'],
  ['OTHER', 'Autre sujet'],
] as const;

export const ACTION_PREFIX = 'action:';
export const SCHOOL_PREFIX = 'etablissement:';

export const MAX_NAME_LENGTH = 100;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_MESSAGE_LENGTH = 5000;
