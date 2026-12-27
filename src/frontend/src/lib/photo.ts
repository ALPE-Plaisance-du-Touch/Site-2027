import 'server-only';
import { ACCEPTED_IMAGES, MAX_PHOTO_BYTES, type PhotoFormState } from '@/components/admin/photo-form';
import { callAsAccount } from './session';

const REASONS: Record<string, string> = {
  unsupported_file: 'Ce fichier n’est pas une image JPEG, PNG ou WebP lisible. Choisissez-en une autre.',
  file_too_large: 'Cette image dépasse 10 Mo. Choisissez-en une plus légère.',
  no_mandate: 'Cette personne n’a pas de mandat cette année\u00a0: aucune page ne montrerait sa photo.',
};

/** Sends the photo of a form to the API: null once it is stored, or what went wrong. */
export async function sendPhoto(path: `/api/${string}`, form: FormData): Promise<PhotoFormState | null> {
  const file = form.get('photo');
  // A browser sends an empty file when none was chosen.
  if (!(file instanceof File) || file.size === 0) return { error: 'Choisissez une image.' };
  if (file.size > MAX_PHOTO_BYTES) return { error: REASONS.file_too_large ?? '' };
  if (file.type && !ACCEPTED_IMAGES.split(',').includes(file.type)) return { error: REASONS.unsupported_file ?? '' };
  const body = new FormData();
  body.set('file', file, file.name);
  const result = await callAsAccount(path, { method: 'PUT', body });
  return result.ok ? null : { error: REASONS[result.error] ?? 'Le site n’a pas accepté cette image.' };
}
