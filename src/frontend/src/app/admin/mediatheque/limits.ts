/** What the API accepts, checked before sending. The total is kept under the limit of next.config.ts. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_SEND_BYTES = 48 * 1024 * 1024;
export const MAX_FILES = 10;

export const MAX_ALT_TEXT_LENGTH = 300;
export const MAX_CAPTION_LENGTH = 500;
export const MAX_CREDIT_LENGTH = 200;

export const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';

/** « 1,2 Mo » or « 350 ko », as the people of the association count. */
export function formatSize(bytes: number): string {
  const format = (value: number, unit: string) =>
    `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${unit}`;
  if (bytes >= 1024 * 1024) return format(bytes / (1024 * 1024), 'Mo');
  return format(Math.max(1, Math.round(bytes / 1024)), 'ko');
}
