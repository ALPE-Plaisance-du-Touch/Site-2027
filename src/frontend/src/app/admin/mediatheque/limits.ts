/** What the API accepts, checked before sending. The total is kept under the limit of next.config.ts. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_SEND_BYTES = 48 * 1024 * 1024;
export const MAX_FILES = 10;

export const MAX_ALT_TEXT_LENGTH = 300;
export const MAX_CAPTION_LENGTH = 500;
export const MAX_CREDIT_LENGTH = 200;

export const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';

export { formatSize } from '@/components/content/media-sources';
