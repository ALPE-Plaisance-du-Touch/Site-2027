import type { ParentField } from '../familles/fields';

/** The fields of the final record: those of the person, then those of the family. */
export type MergeField = ParentField | 'familyName' | 'familyNotes';

export interface MergeFormState {
  values: Record<MergeField, string>;
  errors: Partial<Record<MergeField | 'form', string>>;
}

/** Behind an account, only an administrator may change these. */
export const IDENTITY = ['firstName', 'lastName', 'email'] as const satisfies ParentField[];
