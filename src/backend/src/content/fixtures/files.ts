import sharp from 'sharp';

/** Test files, made on the fly: no binary in the repository, and each case says what it holds. */

const GPS_AND_DEVICE = {
  IFD0: { Make: 'Appareil', Model: 'Essai 1', Copyright: 'Une personne' },
  IFD3: {
    GPSLatitudeRef: 'N',
    GPSLatitude: '43/1 33/1 1200/100',
    GPSLongitudeRef: 'E',
    GPSLongitude: '1/1 17/1 3000/100',
  },
};

function pixels(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 30, g: 90, b: 160 } },
  });
}

/** A landscape photo stored sideways, as phones do, with its place and device. */
export async function phonePhoto(): Promise<Buffer> {
  // Orientation 6: the viewer turns it a quarter clockwise, so it shows 2000 × 3000.
  return pixels(3000, 2000).jpeg().withExif(GPS_AND_DEVICE).withMetadata({ orientation: 6 }).toBuffer();
}

export function smallPng(width = 300, height = 200): Promise<Buffer> {
  return pixels(width, height).png().toBuffer();
}

export function webpImage(): Promise<Buffer> {
  return pixels(1200, 800).webp().toBuffer();
}

/** The smallest readable PDF: one empty page. */
export function onePagePdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** A text file that claims to be a photo. */
export function disguisedText(): Buffer {
  return Buffer.from('Ceci n’est pas une image.\n', 'utf8');
}

/** The first bytes of a JPEG, then nothing readable. */
export function brokenJpeg(): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
}

/** A multipart form holding one file, as a browser sends it. */
export function formWithFile(fileName: string, data: Buffer, type = 'application/octet-stream') {
  const boundary = '----alpe-test-boundary';
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: ${type}\r\n\r\n`,
    ),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

export function gifImage(): Promise<Buffer> {
  return pixels(300, 200).gif().toBuffer();
}

export function avifImage(): Promise<Buffer> {
  return pixels(1200, 800).avif({ effort: 0 }).toBuffer();
}

/** A transparent scan, with its place and device. */
export function tiffImage(): Promise<Buffer> {
  return sharp({ create: { width: 300, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    // The default compression would drop the transparency.
    .tiff({ compression: 'lzw' })
    .withExif(GPS_AND_DEVICE)
    .toBuffer();
}

/** A ZIP archive of uncompressed parts, as far as its directory is read. */
export function zipOf(parts: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(parts)) {
    const data = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    directory.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const entries = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(parts).length, 8);
  end.writeUInt16LE(Object.keys(parts).length, 10);
  end.writeUInt32LE(entries.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, entries, end]);
}

export const officeFile = (mainPart: string, others: Record<string, string> = {}) =>
  zipOf({ '[Content_Types].xml': '<Types/>', [mainPart]: '<main/>', ...others });

export const openDocument = (type: string, others: Record<string, string> = {}) =>
  zipOf({ mimetype: `application/vnd.oasis.opendocument.${type}`, 'content.xml': '<content/>', ...others });

/** One second of silence. */
export function wavSound(encoding = 1): Buffer {
  const samples = Buffer.alloc(8000, 0x80);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(encoding, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24);
  header.writeUInt32LE(8000, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

/** Three frames at 128 kbit/s, after a tag that names someone. */
export function mp3Sound(): Buffer {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  const tag = Buffer.concat([Buffer.from('ID3\u0003\u0000\u0000\u0000\u0000\u0000\u0014', 'latin1'), Buffer.alloc(20, 0x41)]);
  return Buffer.concat([tag, frame, frame, frame]);
}

export function oggSound(codec = 'OpusHead'): Buffer {
  const page = Buffer.alloc(28);
  page.write('OggS', 0, 'latin1');
  page.writeUInt8(1, 26);
  return Buffer.concat([page, Buffer.from(codec, 'latin1'), Buffer.alloc(40)]);
}

function box(type: string, ...content: Buffer[]): Buffer {
  const data = Buffer.concat(content);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + data.length, 0);
  header.write(type, 4, 'latin1');
  return Buffer.concat([header, data]);
}

/** An MP4 file with one track per [handler, codec]. */
export function mp4File(brand: string, tracks: [handler: string, codec: string][] = []): Buffer {
  const track = ([handler, codec]: [string, string]) =>
    box(
      'trak',
      box(
        'mdia',
        box('hdlr', Buffer.alloc(8), Buffer.from(handler, 'latin1'), Buffer.alloc(13)),
        box('minf', box('stbl', box('stsd', Buffer.alloc(8), box(codec, Buffer.alloc(28))))),
      ),
    );
  return Buffer.concat([
    box('ftyp', Buffer.from(brand, 'latin1'), Buffer.alloc(4), Buffer.from('isom', 'latin1')),
    box('mdat', Buffer.alloc(16)),
    box('moov', ...tracks.map(track)),
  ]);
}
