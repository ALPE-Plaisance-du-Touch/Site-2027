import sharp from 'sharp';
import { writeWithAudit, type AuditAuthor, type AuditRecorder, type Transaction } from '../audit/audit.js';
import { isStillReferenced, type Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { MediaKind, Prisma } from '../generated/prisma/client.js';

/** The largest file accepted, documents included. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Wider originals are scaled down: no page shows more. */
const MAX_IMAGE_WIDTH = 2400;
/** Widths of the WebP copies, made when the image is wider. */
export const VERSION_WIDTHS = [480, 960, 1600] as const;
/** About 40 megapixels: a phone photo passes, a decompression bomb does not. */
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_FILE_NAME_LENGTH = 200;

/** The side of a portrait, which the site shows small. */
const PORTRAIT_SIDE = 800;

const JPEG_QUALITY = 82;
const WEBP_QUALITY = 78;

type Format = 'jpeg' | 'png' | 'webp' | 'pdf';

const CONTENT_TYPES: Record<Format, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const startsWith = (data: Buffer, bytes: number[], offset = 0) =>
  data.length >= offset + bytes.length && bytes.every((byte, index) => data[offset + index] === byte);
const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0));

/** What the file is, read from its first bytes: its name and declared type prove nothing. */
export function recognise(data: Buffer): Format | null {
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(data, ascii('RIFF')) && startsWith(data, ascii('WEBP'), 8)) return 'webp';
  if (startsWith(data, ascii('%PDF-'))) return 'pdf';
  return null;
}

const unsupported = () =>
  new ApiError(400, 'unsupported_file', 'Send a JPEG, PNG or WebP image, or a PDF document');

/** The name without its folders or control characters, never empty. */
export function cleanFileName(name: string | undefined): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (clean || 'fichier').slice(0, MAX_FILE_NAME_LENGTH);
}

export interface CleanedFile {
  kind: MediaKind;
  contentType: string;
  data: Buffer;
  width: number | null;
  height: number | null;
  versions: { width: number; height: number; data: Buffer }[];
}

async function cleanImage(data: Buffer, format: Exclude<Format, 'pdf'>): Promise<CleanedFile> {
  // The output keeps no metadata: no place, no device, no ICC profile. The orientation is applied
  // to the pixels first, since its tag goes too.
  const image = () =>
    sharp(data, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
      .autoOrient()
      .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true });

  let original;
  try {
    const encoder =
      format === 'jpeg'
        ? image().jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
        : format === 'png'
          ? image().png({ compressionLevel: 9 })
          : image().webp({ quality: WEBP_QUALITY });
    original = await encoder.toBuffer({ resolveWithObject: true });
  } catch {
    // A truncated, corrupt or oversized image.
    throw unsupported();
  }

  const { width, height } = original.info;
  const versions = [];
  for (const versionWidth of VERSION_WIDTHS) {
    if (versionWidth >= width) break;
    const version = await sharp(original.data)
      .resize({ width: versionWidth })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    versions.push({ width: versionWidth, height: version.info.height, data: version.data });
  }

  return {
    kind: 'IMAGE',
    contentType: CONTENT_TYPES[format],
    data: original.data,
    width,
    height,
    versions,
  };
}

/** Checks a file and returns what is stored of it. */
export async function cleanFile(data: Buffer): Promise<CleanedFile> {
  const format = recognise(data);
  if (!format) throw unsupported();
  if (format !== 'pdf') return cleanImage(data, format);
  // A PDF cannot be re-encoded: it is kept as sent, its own properties included.
  if (!data.subarray(-1024).includes('%%EOF')) throw unsupported();
  return {
    kind: 'DOCUMENT',
    contentType: CONTENT_TYPES.pdf,
    data,
    width: null,
    height: null,
    versions: [],
  };
}

/** A portrait: any image, cut to a square and no larger than the site needs. */
export async function cleanPortrait(data: Buffer): Promise<CleanedFile> {
  const format = recognise(data);
  if (!format || format === 'pdf') throw unsupported();
  let square: Buffer;
  try {
    const upright = await sharp(data, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
      .autoOrient()
      .toBuffer({ resolveWithObject: true });
    const side = Math.min(PORTRAIT_SIDE, upright.info.width, upright.info.height);
    square = await sharp(upright.data)
      .resize({ width: side, height: side, fit: 'cover', position: 'attention' })
      // A transparent image would turn black.
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 95 })
      .toBuffer();
  } catch {
    throw unsupported();
  }
  return cleanFile(square);
}

/** Every field of a file except its bytes. */
export const MEDIA_FIELDS = {
  id: true,
  kind: true,
  fileName: true,
  contentType: true,
  size: true,
  width: true,
  height: true,
  altText: true,
  caption: true,
  credit: true,
  peopleConsent: true,
  createdAt: true,
  updatedAt: true,
  uploadedBy: { select: { id: true, name: true } },
  versions: { select: { width: true, height: true }, orderBy: { width: 'asc' } },
} as const satisfies Prisma.MediaSelect;

/** Prisma stores bytes from a plain array buffer, which a Buffer may not be. */
const bytes = (data: Buffer): Uint8Array<ArrayBuffer> => new Uint8Array(data);

export type MediaRecord = Prisma.MediaGetPayload<{ select: typeof MEDIA_FIELDS }>;

/** Adds a cleaned file to the library, within a larger write. */
export async function insertFile(
  tx: Transaction,
  audit: AuditRecorder,
  author: AuditAuthor,
  file: CleanedFile,
  /** The identifier is fixed by the demonstration data only. */
  given: { fileName: string; id?: string } & Partial<Pick<MediaTexts, 'altText' | 'peopleConsent'>>,
): Promise<MediaRecord> {
  const { versions, ...fields } = file;
  const media = await tx.media.create({
    data: {
      ...given,
      ...fields,
      data: bytes(file.data),
      size: file.data.length,
      uploadedById: author.type === 'ACCOUNT' ? author.id : null,
      versions: {
        create: versions.map(({ width, height, data }) => ({
          width,
          height,
          size: data.length,
          data: bytes(data),
        })),
      },
    },
    select: MEDIA_FIELDS,
  });
  await audit.record({
    action: 'CREATE',
    objectType: 'MEDIA',
    objectId: media.id,
    summary: file.kind === 'IMAGE' ? 'Image ajoutée à la médiathèque' : 'Document ajouté à la médiathèque',
  });
  return media;
}

export function storeFile(
  db: Database,
  author: AuditAuthor,
  fileName: string,
  file: CleanedFile,
  /** Fixed by the demonstration data only. */
  id?: string,
): Promise<MediaRecord> {
  return writeWithAudit(db, author, (tx, audit) =>
    insertFile(tx, audit, author, file, { fileName, ...(id && { id }) }),
  );
}

export interface MediaTexts {
  altText: string | null;
  caption: string | null;
  credit: string | null;
  peopleConsent: boolean;
}

/** How the audit log names each field. Their values may describe someone: never logged. */
const TEXT_FIELDS: Record<keyof MediaTexts, string> = {
  altText: 'texte alternatif',
  caption: 'légende',
  credit: 'crédit',
  peopleConsent: 'accord des personnes',
};

export function updateTexts(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<MediaTexts>,
): Promise<MediaRecord> {
  return writeWithAudit(db, author, async (tx, audit) => {
    const before = await tx.media.findUnique({ where: { id }, select: MEDIA_FIELDS });
    if (!before) throw new ApiError(404, 'not_found', 'File not found');
    const changed = (Object.keys(TEXT_FIELDS) as (keyof MediaTexts)[]).filter(
      (field) => field in input && input[field] !== before[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const media = await tx.media.update({ where: { id }, data: input, select: MEDIA_FIELDS });
    await audit.record({
      action: 'UPDATE',
      objectType: 'MEDIA',
      objectId: id,
      summary: `Fichier modifié : ${changed.map((field) => TEXT_FIELDS[field]).join(', ')}`,
      changes: changed.map((field) => ({ field })),
    });
    return media;
  });
}

export async function deleteFile(db: Database, author: AuditAuthor, id: string): Promise<void> {
  try {
    await writeWithAudit(db, author, async (tx, audit) => {
      const media = await tx.media.findUnique({ where: { id }, select: { id: true } });
      if (!media) throw new ApiError(404, 'not_found', 'File not found');
      await tx.media.delete({ where: { id } });
      await audit.record({
        action: 'DELETE',
        objectType: 'MEDIA',
        objectId: id,
        summary: 'Fichier supprimé de la médiathèque',
      });
    });
  } catch (error) {
    if (isStillReferenced(error)) {
      throw new ApiError(409, 'media_in_use', 'A content uses this file: remove it from there first');
    }
    throw error;
  }
}
