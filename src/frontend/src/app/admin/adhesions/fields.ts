/** The forms of a membership: what they hold and how they say what is wrong. */

export type NewMembershipField =
  | 'familyId'
  | 'firstYear'
  | 'joinedOn'
  | 'paymentMeans'
  | 'paymentReceived'
  | 'rate'
  | 'fee'
  | 'donation'
  | 'payerEmail'
  | 'comment';

export interface NewMembershipFormState {
  values: Record<NewMembershipField, string>;
  errors: Partial<Record<NewMembershipField | 'form', string>>;
}

export interface MembershipFormState {
  values: { status: string; comment: string };
  errors: { status?: string; comment?: string; form?: string };
}

export const MAX_EMAIL_LENGTH = 254;
export const MAX_TEXT_LENGTH = 120;
export const MAX_COMMENT_LENGTH = 5000;
