import type { AuditAuthor, Transaction } from '../audit/audit.js';
import { ApiError } from '../errors.js';
import type { ContentKind, PublicationState } from '../generated/prisma/client.js';
import { markdownToRichContent } from './markdown.js';
import {
  checkFiles,
  imagesWithoutAltText,
  mediaIdsOf,
  recordingsWithoutTranscript,
  replaceMediaUses,
} from './media-uses.js';
import { checkRichContent, type RichContent } from './rich-content.js';

/** The rule every kind of content follows, from draft to publication. */

export type PublicationStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';

/** « Scheduled » is a published content whose date is still to come. */
export function statusOf(
  { state, publishedAt }: { state: PublicationState; publishedAt: Date | null },
  now = new Date(),
): PublicationStatus {
  if (state === 'DRAFT') return 'DRAFT';
  return publishedAt && publishedAt > now ? 'SCHEDULED' : 'PUBLISHED';
}

/** The filter that finds contents in a given status. */
export function whereStatus(status: PublicationStatus, now = new Date()) {
  switch (status) {
    case 'DRAFT':
      return { state: 'DRAFT' as const };
    case 'SCHEDULED':
      return { state: 'PUBLISHED' as const, publishedAt: { gt: now } };
    case 'PUBLISHED':
      return { state: 'PUBLISHED' as const, publishedAt: { lte: now } };
  }
}

export const EMPTY_CONTENT: RichContent = { type: 'doc', content: [] };

/** Rich content as sent: the editor's JSON, or Markdown as a string. Checked either way. */
export function richInput(value: unknown): RichContent {
  return typeof value === 'string' ? markdownToRichContent(value) : checkRichContent(value);
}

/** What a content shows from the library: its rich texts, and its images given by field. */
export interface ContentFiles {
  contents: RichContent[];
  images: Record<string, string | null | undefined>;
}

/** Refuses files that are missing from the library, or of the wrong kind. Drafts included. */
export async function checkContentFiles(tx: Transaction, files: ContentFiles): Promise<void> {
  const ids = Object.values(files.images).filter((id): id is string => Boolean(id));
  const found = await tx.media.findMany({ where: { id: { in: ids } }, select: { id: true, kind: true } });
  for (const [field, id] of Object.entries(files.images)) {
    if (!id) continue;
    const media = found.find((candidate) => candidate.id === id);
    if (!media) throw new ApiError(400, 'invalid_image', `${field}: this file is not in the media library`);
    if (media.kind !== 'IMAGE') throw new ApiError(400, 'invalid_image', `${field}: this file is not an image`);
  }
  for (const content of files.contents) await checkFiles(tx, content);
}

/**
 * A published content shows no image without alt text, unless it is decorative where shown, and
 * plays no recording without transcript.
 */
export async function refuseUndescribedFiles(tx: Transaction, files: ContentFiles): Promise<void> {
  const fromContents = await imagesWithoutAltText(tx, files.contents);
  const fields = Object.values(files.images).filter((id): id is string => Boolean(id));
  const fromFields = (
    await tx.media.findMany({ where: { id: { in: fields }, altText: null }, select: { id: true } })
  ).map(({ id }) => id);
  const missing = [...new Set([...fromFields, ...fromContents])];
  if (missing.length > 0) {
    throw new ApiError(
      409,
      'missing_alt_text',
      `Give these images an alt text in the media library, or mark them decorative, before publishing: ${missing.join(', ')}`,
    );
  }
  const silent = await recordingsWithoutTranscript(tx, files.contents);
  if (silent.length > 0) {
    throw new ApiError(
      409,
      'missing_transcript',
      `Give these recordings a transcript in the media library before publishing: ${silent.join(', ')}`,
    );
  }
}

/** Records the files a content uses, in the transaction of its save. */
export function recordUses(
  tx: Transaction,
  kind: ContentKind,
  id: string,
  files: ContentFiles,
): Promise<void> {
  const ids = [
    ...Object.values(files.images).filter((mediaId): mediaId is string => Boolean(mediaId)),
    ...files.contents.flatMap(mediaIdsOf),
  ];
  return replaceMediaUses(tx, kind, id, ids);
}

/** The account behind a write: a token writes for its owner. */
export async function accountOf(tx: Transaction, author: AuditAuthor): Promise<string | null> {
  if (author.type === 'ACCOUNT') return author.id;
  if (author.type === 'SYSTEM') return null;
  const token = await tx.apiToken.findUnique({ where: { id: author.id }, select: { ownerId: true } });
  return token?.ownerId ?? null;
}

export const AUTHORS = {
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} as const;
