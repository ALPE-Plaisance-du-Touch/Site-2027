/** What the photo form and its Server Actions share. */

export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/tiff';
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export interface PhotoFormState {
  error: string;
}
