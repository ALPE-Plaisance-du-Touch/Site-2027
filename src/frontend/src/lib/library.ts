import 'server-only';
import { callApi } from './api';
import type { Media, MediaKind, Page } from './api-types';
import { mediaIdsOf, type RichContent } from './rich-content';
import { readAsAccount } from './session';

// The latest files of each kind, offered by the editor and the image fields.
const OFFERED = 100;

/** Each file by its identifier. A file gone from the library is left out, not an error. */
export async function readFiles(ids: string[]): Promise<Record<string, Media>> {
  const found = await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const response = await callApi(`/api/media/${encodeURIComponent(id)}`);
      return response.ok ? ((await response.json()) as Media) : null;
    }),
  );
  return Object.fromEntries(found.filter((media): media is Media => media !== null).map((media) => [media.id, media]));
}

/** The files a content shows, for its preview. */
export function filesOfContent(content: RichContent, others: (string | null)[] = []) {
  return readFiles([...mediaIdsOf(content), ...others.filter((id): id is string => Boolean(id))]);
}

/** What the editor and the image fields offer: the latest files, and those the content already uses. */
export async function readLibrary(used: (string | null)[] = []): Promise<Media[]> {
  const read = (kind: MediaKind) =>
    readAsAccount<Page<Media>>(`/api/media?kind=${kind}&pageSize=${OFFERED}`);
  const lists = await Promise.all((['IMAGE', 'DOCUMENT', 'AUDIO'] as const).map(read));
  const offered = lists.flatMap(({ items }) => items);
  const missing = used.filter((id): id is string => Boolean(id) && !offered.some((media) => media.id === id));
  return [...offered, ...Object.values(await readFiles(missing))];
}

/** The choices of an image field, as [id, label]. */
export function imageChoices(library: Media[]): [string, string][] {
  return library
    .filter(({ kind }) => kind === 'IMAGE')
    .map(({ id, fileName, altText }) => [id, altText ? fileName : `${fileName} (sans texte alternatif)`]);
}
