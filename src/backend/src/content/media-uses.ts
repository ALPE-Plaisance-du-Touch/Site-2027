import type { Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { ContentKind, MediaKind } from '../generated/prisma/client.js';
import { walk, type RichContent } from './rich-content.js';

/** Where a content shows a file of the library. */
export interface FileUse {
  mediaId: string;
  kind: MediaKind;
  path: string;
  decorative: boolean;
}

/** The blocks that show or offer a file, and the kind each needs. */
const FILE_BLOCKS = new Map<string, MediaKind>([
  ['image', 'IMAGE'],
  ['document', 'DOCUMENT'],
  ['audio', 'AUDIO'],
]);

const NAMES: Record<MediaKind, string> = { IMAGE: 'an image', DOCUMENT: 'a document', AUDIO: 'a recording' };

export function filesUsed(content: RichContent): FileUse[] {
  const uses: FileUse[] = [];
  for (const { node, path } of walk(content)) {
    const kind = FILE_BLOCKS.get(node.type);
    if (!kind) continue;
    uses.push({
      mediaId: String(node.attrs?.mediaId),
      kind,
      path,
      decorative: node.attrs?.decorative === true,
    });
  }
  return uses;
}

/** The files a content uses, once each, in their order of appearance. */
export function mediaIdsOf(content: RichContent): string[] {
  return [...new Set(filesUsed(content).map(({ mediaId }) => mediaId))];
}

/** Refuses a content that shows a file missing from the library, or one of another kind than its block. */
export async function checkFiles(db: Database | Transaction, content: RichContent): Promise<void> {
  const uses = filesUsed(content);
  if (uses.length === 0) return;
  const found = await db.media.findMany({
    where: { id: { in: [...new Set(uses.map(({ mediaId }) => mediaId))] } },
    select: { id: true, kind: true },
  });
  const kinds = new Map(found.map(({ id, kind }) => [id, kind]));
  for (const use of uses) {
    const kind = kinds.get(use.mediaId);
    const fault = !kind
      ? 'this file is not in the media library'
      : kind !== use.kind
        ? `this file is ${NAMES[kind]}, not ${NAMES[use.kind]}`
        : null;
    if (fault) {
      throw new ApiError(400, 'invalid_content', `Content refused at ${use.path}.attrs.mediaId: ${fault}`);
    }
  }
}

/**
 * The images a content shows as information while the library holds no alt text for them: such a
 * content cannot be published.
 */
export async function imagesWithoutAltText(
  db: Database | Transaction,
  contents: RichContent[],
): Promise<string[]> {
  const informative = new Set(
    contents.flatMap((content) =>
      filesUsed(content)
        .filter(({ kind, decorative }) => kind === 'IMAGE' && !decorative)
        .map(({ mediaId }) => mediaId),
    ),
  );
  if (informative.size === 0) return [];
  const missing = await db.media.findMany({
    where: { id: { in: [...informative] }, altText: null },
    select: { id: true },
  });
  const ids = new Set(missing.map(({ id }) => id));
  return [...informative].filter((id) => ids.has(id));
}

/** The recordings a content plays while the library holds no transcript for them. */
export async function recordingsWithoutTranscript(
  db: Database | Transaction,
  contents: RichContent[],
): Promise<string[]> {
  const played = contents
    .flatMap(filesUsed)
    .filter(({ kind }) => kind === 'AUDIO')
    .map(({ mediaId }) => mediaId);
  if (played.length === 0) return [];
  const missing = await db.media.findMany({
    where: { id: { in: played }, transcript: null },
    select: { id: true },
  });
  return missing.map(({ id }) => id);
}

/**
 * Records the files a content uses, replacing what its previous save recorded. Called in the same
 * transaction as the save, so that a file in use can never be deleted in between.
 */
export async function replaceMediaUses(
  tx: Transaction,
  contentKind: ContentKind,
  contentId: string,
  mediaIds: string[],
): Promise<void> {
  await tx.mediaUse.deleteMany({ where: { contentKind, contentId } });
  if (mediaIds.length === 0) return;
  await tx.mediaUse.createMany({
    data: [...new Set(mediaIds)].map((mediaId) => ({ mediaId, contentKind, contentId })),
  });
}
