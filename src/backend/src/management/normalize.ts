/**
 * The comparisons of `docs/regles-metier-workflows.md`, written once: every phase of the
 * management matches people, phones and schools with them.
 */

/** Text without spaces around it; nothing becomes an empty string. */
export const norm = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

/** `norm`, in lower case. */
export const low = (value: unknown): string => norm(value).toLowerCase();

/** `low`, without accents. */
export const fold = (value: unknown): string => low(value).normalize('NFD').replace(/[̀-ͯ]/g, '');

/** A first name as people are compared by it: folded, letters and digits only. */
export const nameKey = (value: unknown): string => fold(value).replace(/[^a-z0-9]/g, '');

/** First names compatible: the same, or one of them unknown. */
export const sameFirstName = (a: unknown, b: unknown): boolean => {
  const [left, right] = [nameKey(a), nameKey(b)];
  return left === '' || right === '' || left === right;
};

const MIN_PHONE_DIGITS = 9;

/**
 * The key a phone is compared by: digits only, the international prefix without « + » or « 00 »,
 * a French number of ten digits written with 33. Null when it is not a phone.
 */
export function phoneKey(value: unknown): string | null {
  let digits = norm(value).split('@')[0]?.replace(/[^\d+]/g, '') ?? '';
  digits = digits.replace(/^\+/, '').replace(/^00/, '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) digits = `33${digits.slice(1)}`;
  return digits.length >= MIN_PHONE_DIGITS ? digits : null;
}

/** A phone as stored: +33612345678. Null when it is not a phone. */
export function storedPhone(value: unknown): string | null {
  const key = phoneKey(value);
  return key && `+${key}`;
}

/** A stored phone as people read it: +33 6 12 34 56 78 for a French one, as stored otherwise. */
export function displayPhone(stored: string): string {
  const french = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(stored);
  return french ? `+33 ${french.slice(1).join(' ')}` : stored;
}
