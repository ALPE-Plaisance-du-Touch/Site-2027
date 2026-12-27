/** What the API accepts, checked before sending. The total is kept under the limit of next.config.ts. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_SEND_BYTES = 48 * 1024 * 1024;
export const MAX_FILES = 10;

export const MAX_ALT_TEXT_LENGTH = 300;
export const MAX_TRANSCRIPT_LENGTH = 20_000;
export const MAX_CAPTION_LENGTH = 500;
export const MAX_CREDIT_LENGTH = 200;

/**
 * What the file dialog offers. HEIC is left out on purpose: an iPhone then converts its photos to
 * JPEG by itself.
 */
export const ACCEPTED_TYPES = [
  'image/jpeg,image/png,image/webp,image/gif,image/avif,image/tiff',
  'application/pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp',
  'audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.oga,.opus,.wav',
].join(',');

export { formatSize } from '@/components/content/media-sources';
