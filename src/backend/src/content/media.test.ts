import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors.js';
import {
  brokenJpeg,
  disguisedText,
  onePagePdf,
  phonePhoto,
  smallPng,
  webpImage,
} from './fixtures/files.js';
import { cleanFile, cleanFileName, recognise } from './media.js';

describe('files of the library', () => {
  it('are recognised by their first bytes', async () => {
    expect(recognise(await phonePhoto())).toBe('jpeg');
    expect(recognise(await smallPng())).toBe('png');
    expect(recognise(await webpImage())).toBe('webp');
    expect(recognise(onePagePdf())).toBe('pdf');
    expect(recognise(disguisedText())).toBeNull();
  });

  it('lose their place, device and profile, and keep the way they were taken', async () => {
    const original = await sharp(await phonePhoto()).metadata();
    expect(original.exif).toBeDefined();

    const cleaned = await cleanFile(await phonePhoto());
    const stored = await sharp(cleaned.data).metadata();

    expect(stored.exif).toBeUndefined();
    expect(stored.icc).toBeUndefined();
    expect(stored.xmp).toBeUndefined();
    expect(stored.orientation).toBeUndefined();
    // Upright, as the phone showed it.
    expect([cleaned.width, cleaned.height]).toEqual([2000, 3000]);
    expect([stored.width, stored.height]).toEqual([2000, 3000]);
    expect(cleaned.contentType).toBe('image/jpeg');
  });

  it('get smaller WebP copies, only below their own width', async () => {
    const photo = await cleanFile(await phonePhoto());
    expect(photo.versions.map(({ width }) => width)).toEqual([480, 960, 1600]);
    for (const version of photo.versions) {
      const read = await sharp(version.data).metadata();
      expect(read.format).toBe('webp');
      expect(read.width).toBe(version.width);
      expect(read.exif).toBeUndefined();
    }

    expect((await cleanFile(await smallPng())).versions).toEqual([]);
  });

  it('are scaled down to 2400 px at most', async () => {
    const cleaned = await cleanFile(await sharp({
      create: { width: 4000, height: 1000, channels: 3, background: '#808080' },
    }).png().toBuffer());

    expect([cleaned.width, cleaned.height]).toEqual([2400, 600]);
  });

  it('keep a PDF as sent', async () => {
    const pdf = onePagePdf();
    const cleaned = await cleanFile(pdf);

    expect(cleaned.kind).toBe('DOCUMENT');
    expect(Buffer.compare(cleaned.data, pdf)).toBe(0);
  });

  it('refuse anything else, and anything unreadable', async () => {
    for (const file of [disguisedText(), brokenJpeg(), Buffer.from('%PDF-1.4 cut short')]) {
      const refusal = await cleanFile(file).catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(ApiError);
      expect(refusal).toMatchObject({ statusCode: 400, code: 'unsupported_file' });
    }
  });

  it('keep their name without folders', () => {
    expect(cleanFileName('C:\\Photos\\sortie.jpg')).toBe('sortie.jpg');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd');
    expect(cleanFileName('\u0000\u0007')).toBe('fichier');
    expect(cleanFileName(undefined)).toBe('fichier');
  });
});
