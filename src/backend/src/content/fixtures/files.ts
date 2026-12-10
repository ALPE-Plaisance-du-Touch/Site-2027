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
