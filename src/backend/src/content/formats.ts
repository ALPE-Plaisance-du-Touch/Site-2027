import type { MediaKind } from '../generated/prisma/client.js';

/**
 * What a file is, read from its bytes: its name and declared type prove nothing. A container
 * (ZIP, MP4, Ogg) is opened far enough to know what it holds, never unpacked.
 */

interface FormatRule {
  kind: MediaKind;
  /** The type it is served under. An image may be stored in another format: see `cleanImage`. */
  contentType: string;
  /** The first one is given to a file whose name ends otherwise. */
  extensions: readonly [string, ...string[]];
}

const OFFICE = 'application/vnd.openxmlformats-officedocument';
const OPEN_DOCUMENT = 'application/vnd.oasis.opendocument';

export const FORMATS = {
  jpeg: { kind: 'IMAGE', contentType: 'image/jpeg', extensions: ['jpg', 'jpeg'] },
  png: { kind: 'IMAGE', contentType: 'image/png', extensions: ['png'] },
  webp: { kind: 'IMAGE', contentType: 'image/webp', extensions: ['webp'] },
  gif: { kind: 'IMAGE', contentType: 'image/gif', extensions: ['gif'] },
  avif: { kind: 'IMAGE', contentType: 'image/avif', extensions: ['avif'] },
  tiff: { kind: 'IMAGE', contentType: 'image/tiff', extensions: ['tif', 'tiff'] },
  pdf: { kind: 'DOCUMENT', contentType: 'application/pdf', extensions: ['pdf'] },
  docx: { kind: 'DOCUMENT', contentType: `${OFFICE}.wordprocessingml.document`, extensions: ['docx'] },
  xlsx: { kind: 'DOCUMENT', contentType: `${OFFICE}.spreadsheetml.sheet`, extensions: ['xlsx'] },
  pptx: { kind: 'DOCUMENT', contentType: `${OFFICE}.presentationml.presentation`, extensions: ['pptx'] },
  odt: { kind: 'DOCUMENT', contentType: `${OPEN_DOCUMENT}.text`, extensions: ['odt'] },
  ods: { kind: 'DOCUMENT', contentType: `${OPEN_DOCUMENT}.spreadsheet`, extensions: ['ods'] },
  odp: { kind: 'DOCUMENT', contentType: `${OPEN_DOCUMENT}.presentation`, extensions: ['odp'] },
  mp3: { kind: 'AUDIO', contentType: 'audio/mpeg', extensions: ['mp3'] },
  m4a: { kind: 'AUDIO', contentType: 'audio/mp4', extensions: ['m4a', 'mp4'] },
  ogg: { kind: 'AUDIO', contentType: 'audio/ogg', extensions: ['ogg', 'oga', 'opus'] },
  wav: { kind: 'AUDIO', contentType: 'audio/wav', extensions: ['wav'] },
} as const satisfies Record<string, FormatRule>;

export type Format = keyof typeof FORMATS;
export type ImageFormat = { [Name in Format]: (typeof FORMATS)[Name]['kind'] extends 'IMAGE' ? Name : never }[Format];

export const isImage = (format: Format): format is ImageFormat => FORMATS[format].kind === 'IMAGE';

/** What the site refuses with a reason of its own, since the sender can do something about it. */
export type Refused = 'heic' | 'macros';

const startsWith = (data: Buffer, bytes: number[], offset = 0) =>
  data.length >= offset + bytes.length && bytes.every((byte, index) => data[offset + index] === byte);
const textAt = (data: Buffer, start: number, length: number) =>
  data.subarray(start, start + length).toString('latin1');

export function recognise(data: Buffer): Format | Refused | null {
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(data, [0x49, 0x49, 0x2a, 0x00]) || startsWith(data, [0x4d, 0x4d, 0x00, 0x2a])) return 'tiff';
  if (startsWith(data, [0x50, 0x4b, 0x03, 0x04])) return recogniseZip(data);
  const start = textAt(data, 0, 6);
  if (start === 'GIF87a' || start === 'GIF89a') return 'gif';
  if (start.startsWith('%PDF-')) return 'pdf';
  if (start.startsWith('RIFF')) {
    const type = textAt(data, 8, 4);
    return type === 'WEBP' ? 'webp' : type === 'WAVE' && isPlayableWav(data) ? 'wav' : null;
  }
  if (start.startsWith('OggS')) return isPlayableOgg(data) ? 'ogg' : null;
  if (textAt(data, 4, 4) === 'ftyp') return recogniseIsoMedia(data);
  return isMp3(data) ? 'mp3' : null;
}

// ---------------------------------------------------------------------------------------------
// Office documents: ZIP archives, told apart by the names of their parts.
// ---------------------------------------------------------------------------------------------

interface ZipEntry {
  name: string;
  /** Stored as is, rather than compressed. */
  isStored: boolean;
  size: number;
  /** Where its local header starts. */
  offset: number;
}

const END_OF_ZIP = 0x06054b50;
const END_OF_ZIP_LENGTH = 22;
const MAX_ZIP_COMMENT = 0xffff;
const ZIP_ENTRY = 0x02014b50;
const ZIP_ENTRY_LENGTH = 46;
const LOCAL_HEADER_LENGTH = 30;

/** The entries of the archive's own directory, or null when it cannot be read whole. */
function zipEntries(data: Buffer): ZipEntry[] | null {
  let end = data.length - END_OF_ZIP_LENGTH;
  const lowest = Math.max(0, end - MAX_ZIP_COMMENT);
  while (end >= lowest && data.readUInt32LE(end) !== END_OF_ZIP) end -= 1;
  if (end < lowest) return null;

  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  const entries: ZipEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    if (at + ZIP_ENTRY_LENGTH > end || data.readUInt32LE(at) !== ZIP_ENTRY) return null;
    const nameLength = data.readUInt16LE(at + 28);
    entries.push({
      // The same part under either separator.
      name: textAt(data, at + ZIP_ENTRY_LENGTH, nameLength).replaceAll('\\', '/'),
      isStored: data.readUInt16LE(at + 10) === 0,
      size: data.readUInt32LE(at + 20),
      offset: data.readUInt32LE(at + 42),
    });
    at += ZIP_ENTRY_LENGTH + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return entries;
}

// Word on the web numbers its main part.
const MAIN_PARTS: [RegExp, Format][] = [
  [/^word\/document\d*\.xml$/, 'docx'],
  [/^xl\/workbook\d*\.xml$/, 'xlsx'],
  [/^ppt\/presentation\d*\.xml$/, 'pptx'],
];

/** Programs a document would run on the computer of whoever opens it. */
const MACROS = [
  // Office: Visual Basic, ActiveX controls and the macro sheets of old Excel.
  /(^|\/)vba[^/]*\.(bin|xml)$/i,
  /(^|\/)activeX\//i,
  /^xl\/macrosheets\//i,
  // OpenDocument: any module, besides the empty library LibreOffice may write.
  /^Basic\/.+\/(?!script-l[bc]\.xml$)[^/]+$/i,
  /^Scripts\/.*[^/]$/i,
];

function recogniseZip(data: Buffer): Format | Refused | null {
  const entries = zipEntries(data);
  if (!entries) return null;
  const names = entries.map(({ name }) => name);
  const format = names.includes('[Content_Types].xml')
    ? MAIN_PARTS.find(([part]) => names.some((name) => part.test(name)))?.[1]
    : openDocumentOf(data, entries);
  if (!format) return null;
  return names.some((name) => MACROS.some((macro) => macro.test(name))) ? 'macros' : format;
}

/** An OpenDocument file says its type in a part of its own, never compressed. */
function openDocumentOf(data: Buffer, entries: ZipEntry[]): Format | undefined {
  const entry = entries.find(({ name }) => name === 'mimetype');
  if (!entry?.isStored || entry.offset + LOCAL_HEADER_LENGTH > data.length) return undefined;
  const start =
    entry.offset +
    LOCAL_HEADER_LENGTH +
    data.readUInt16LE(entry.offset + 26) +
    data.readUInt16LE(entry.offset + 28);
  const type = textAt(data, start, Math.min(entry.size, 100));
  return (['odt', 'ods', 'odp'] as const).find((format) => FORMATS[format].contentType === type);
}

// ---------------------------------------------------------------------------------------------
// MP4 and its relatives: AVIF and HEIC images, M4A recordings. Boxes inside boxes.
// ---------------------------------------------------------------------------------------------

interface Box {
  type: string;
  start: number;
  end: number;
}

function* boxesOf(data: Buffer, start: number, end: number): Generator<Box> {
  let at = start;
  while (at + 8 <= end) {
    const short = data.readUInt32BE(at);
    const isLong = short === 1;
    if (isLong && at + 16 > end) return;
    const size = isLong ? Number(data.readBigUInt64BE(at + 8)) : short === 0 ? end - at : short;
    const header = isLong ? 16 : 8;
    if (size < header || at + size > end) return;
    yield { type: textAt(data, at + 4, 4), start: at + header, end: at + size };
    at += size;
  }
}

/** Every box found by following a path of types. */
function boxesAt(data: Buffer, path: string[], from: Box): Box[] {
  return path.reduce<Box[]>(
    (parents, type) =>
      parents.flatMap((parent) => [...boxesOf(data, parent.start, parent.end)].filter((box) => box.type === type)),
    [from],
  );
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

function recogniseIsoMedia(data: Buffer): Format | Refused | null {
  const file: Box = { type: 'file', start: 0, end: data.length };
  const [header] = boxesOf(data, 0, data.length);
  if (!header || header.end - header.start < 8) return null;
  const main = textAt(data, header.start, 4);
  const brands = [main];
  for (let at = header.start + 8; at + 4 <= header.end; at += 4) brands.push(textAt(data, at, 4));
  if (brands.includes('avif')) return 'avif';
  if (HEIC_BRANDS.has(main)) return 'heic';
  // QuickTime: no browser but Safari plays it.
  if (main === 'qt  ') return null;

  // An MP4 file may be a film: a recording has a sound track, and no picture track.
  const media = boxesAt(data, ['moov', 'trak', 'mdia'], file);
  const kinds = media.map((box) => {
    const [handler] = boxesAt(data, ['hdlr'], box);
    return handler ? textAt(data, handler.start + 8, 4) : '';
  });
  if (!kinds.includes('soun') || kinds.some((kind) => ['vide', 'auxv', 'pict'].includes(kind))) return null;
  // AAC, which every browser plays; not ALAC, nor the AMR of old phones.
  const codecs = media
    .filter((_, index) => kinds[index] === 'soun')
    .flatMap((box) => boxesAt(data, ['minf', 'stbl', 'stsd'], box))
    .map((box) => textAt(data, box.start + 12, 4));
  return codecs.length > 0 && codecs.every((codec) => codec === 'mp4a') ? 'm4a' : null;
}

// ---------------------------------------------------------------------------------------------
// The other recordings.
// ---------------------------------------------------------------------------------------------

/** Vorbis or Opus, the two sounds browsers play, and no Theora film beside. */
function isPlayableOgg(data: Buffer): boolean {
  if (data.length < 28) return false;
  const packet = 27 + data.readUInt8(26);
  const isSound = textAt(data, packet, 8) === 'OpusHead' || textAt(data, packet, 7) === '\u0001vorbis';
  return isSound && !data.subarray(0, 4096).includes('\u0080theora', 0, 'latin1');
}

/** Whole samples, extensible or floating: what browsers play of all that a WAV file may hold. */
const WAV_ENCODINGS = new Set([1, 3, 0xfffe]);

function isPlayableWav(data: Buffer): boolean {
  let hasFormat = false;
  let at = 12;
  while (at + 8 <= data.length) {
    const type = textAt(data, at, 4);
    if (type === 'data') return hasFormat;
    if (type === 'fmt ') {
      if (at + 10 > data.length || !WAV_ENCODINGS.has(data.readUInt16LE(at + 8))) return false;
      hasFormat = true;
    }
    const size = data.readUInt32LE(at + 4);
    // Chunks start on even bytes.
    at += 8 + size + (size % 2);
  }
  return false;
}

const MPEG1_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG2_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES = [44_100, 48_000, 32_000];

/** The length of the MP3 frame that starts there, or null when none does. */
function mp3FrameLength(data: Buffer, at: number): number | null {
  if (at + 4 > data.length) return null;
  const [first, second, third] = [data.readUInt8(at), data.readUInt8(at + 1), data.readUInt8(at + 2)];
  const version = (second >> 3) & 3;
  // Eleven bits set, a known version, and layer 3.
  if (first !== 0xff || (second & 0xe0) !== 0xe0 || version === 1 || ((second >> 1) & 3) !== 1) return null;
  const isMpeg1 = version === 3;
  const bitrate = (isMpeg1 ? MPEG1_BITRATES : MPEG2_BITRATES)[third >> 4];
  const rate = SAMPLE_RATES[(third >> 2) & 3];
  if (!bitrate || !rate) return null;
  const sampleRate = isMpeg1 ? rate : version === 2 ? rate / 2 : rate / 4;
  return Math.floor(((isMpeg1 ? 144_000 : 72_000) * bitrate) / sampleRate) + ((third >> 1) & 1);
}

function isMp3(data: Buffer): boolean {
  let at = 0;
  if (textAt(data, 0, 3) === 'ID3' && data.length > 10) {
    // Four times seven bits.
    at = 10 + [6, 7, 8, 9].reduce((size, index) => size * 128 + (data.readUInt8(index) & 0x7f), 0);
    // Some programs pad the tag beyond the length it gives.
    while (at < data.length && data[at] === 0) at += 1;
  }
  // Two frames in a row: one alone looks like many other things.
  const length = mp3FrameLength(data, at);
  return length !== null && mp3FrameLength(data, at + length) !== null;
}
