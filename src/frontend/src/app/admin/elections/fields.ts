/** The forms of an electoral list: what they hold and how they say what is wrong. */

export const COUNT_FIELDS = [
  'registered',
  'voters',
  'blankOrInvalid',
  'seats',
  'seatsAlpe',
  'seatsFcpe',
  'seatsPeep',
  'seatsOther',
] as const;

export type CountField = (typeof COUNT_FIELDS)[number];

export interface ResultsFormState {
  values: Record<CountField | 'turnoutPercent' | 'notes', string>;
  errors: Partial<Record<CountField | 'turnoutPercent' | 'notes' | 'form', string>>;
}

export interface PublicationFormState {
  values: { shown: string; nameFormat: string; contactEmails: string };
  errors: { shown?: string; nameFormat?: string; contactEmails?: string; form?: string };
}

export interface CandidateFormState {
  values: { firstName: string; lastName: string; role: string; result: string; guardianId: string; notes: string };
  errors: { firstName?: string; lastName?: string; role?: string; result?: string; guardianId?: string; notes?: string; form?: string };
}

export const MAX_NAME_LENGTH = 80;
export const MAX_NOTES_LENGTH = 5000;
export const MAX_ADDRESSES = 10;

export const COUNT_LABELS: Record<CountField, string> = {
  registered: 'Inscrits',
  voters: 'Votants',
  blankOrInvalid: 'Blancs ou nuls',
  seats: 'Sièges à pourvoir',
  seatsAlpe: 'Sièges ALPE',
  seatsFcpe: 'Sièges FCPE',
  seatsPeep: 'Sièges PEEP',
  seatsOther: 'Autres sièges',
};
