import { cache } from 'react';
import type { Media, MediaDetail } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';

export const PATH = '/admin/mediatheque';

/** The tabs of the list, as they appear in the address, and what each asks the API. */
export const TABS = new Map<string, { label: string; query: Record<string, string> }>([
  ['', { label: 'Tous', query: {} }],
  ['images', { label: 'Images', query: { kind: 'IMAGE' } }],
  ['documents', { label: 'Documents', query: { kind: 'DOCUMENT' } }],
  ['audio', { label: 'Audio', query: { kind: 'AUDIO' } }],
  ['sans-texte', { label: 'Sans texte alternatif', query: { withoutAltText: 'true' } }],
]);

/** The file of the address, for the pages of its folder and their titles. */
export const readMedia = cache(async (segment: string): Promise<MediaDetail> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<MediaDetail>(`/api/media/${segment}`);
});

export { fileUrl, mediaSources as imageSources } from '@/components/content/media-sources';

/** True when the image needs an alt text before a content can show it. */
export const lacksAltText = ({ kind, altText }: Pick<Media, 'kind' | 'altText'>) =>
  kind === 'IMAGE' && !altText;

/** True when the recording needs a transcript before a content can play it. */
export const lacksTranscript = ({ kind, transcript }: Pick<Media, 'kind' | 'transcript'>) =>
  kind === 'AUDIO' && !transcript;
