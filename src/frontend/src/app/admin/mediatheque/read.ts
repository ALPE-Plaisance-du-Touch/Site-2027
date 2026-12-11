import { cache } from 'react';
import type { Media, MediaDetail } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';

export const PATH = '/admin/mediatheque';

/** The tabs of the list, as they appear in the address, and what each asks the API. */
export const TABS = new Map<string, { label: string; query: Record<string, string> }>([
  ['', { label: 'Tous', query: {} }],
  ['images', { label: 'Images', query: { kind: 'IMAGE' } }],
  ['documents', { label: 'Documents', query: { kind: 'DOCUMENT' } }],
  ['sans-texte', { label: 'Sans texte alternatif', query: { withoutAltText: 'true' } }],
]);

/** The file of the address, for the pages of its folder and their titles. */
export const readMedia = cache(async (segment: string): Promise<MediaDetail> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<MediaDetail>(`/api/media/${segment}`);
});

export const fileUrl = (id: string) => `/api/media/${encodeURIComponent(id)}/file`;

/** The stored copies of an image, for the browser to pick the one that fits. */
export function imageSources({ id, width, versions }: Pick<Media, 'id' | 'width' | 'versions'>) {
  const copies = versions.map(
    (version) => `/api/media/${encodeURIComponent(id)}/${version.width} ${version.width}w`,
  );
  const smallest = versions.reduce<number | null>(
    (least, version) => (least === null || version.width < least ? version.width : least),
    null,
  );
  return {
    src: smallest ? `/api/media/${encodeURIComponent(id)}/${smallest}` : fileUrl(id),
    srcSet: [...copies, ...(width ? [`${fileUrl(id)} ${width}w`] : [])].join(', ') || undefined,
  };
}

/** True when the image needs an alt text before a content can show it. */
export const lacksAltText = ({ kind, altText }: Pick<Media, 'kind' | 'altText'>) =>
  kind === 'IMAGE' && !altText;
