import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors.js';
import {
  avifImage,
  brokenJpeg,
  disguisedText,
  gifImage,
  mp3Sound,
  mp4File,
  officeFile,
  onePagePdf,
  phonePhoto,
  smallPng,
  tiffImage,
} from './fixtures/files.js';
import { cleanFile, cleanFileName, cleanPortrait } from './media.js';

describe('files of the library', () => {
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

  it('are stored in a format every page and every sharing site shows', async () => {
    for (const [file, contentType, format] of [
      [await gifImage(), 'image/png', 'png'],
      [await avifImage(), 'image/webp', 'webp'],
      [await tiffImage(), 'image/jpeg', 'jpeg'],
    ] as const) {
      const cleaned = await cleanFile(file);
      const stored = await sharp(cleaned.data).metadata();
      expect(cleaned).toMatchObject({ kind: 'IMAGE', contentType });
      expect(stored.format).toBe(format);
      expect(stored.exif).toBeUndefined();
    }
    // What was transparent is white, not black.
    const scan = await cleanFile(await tiffImage());
    const { channels } = await sharp(scan.data).stats();
    expect(channels[0]?.mean).toBeGreaterThan(250);
  });

  it('keep only the first picture of an animated image', async () => {
    const frame = (background: string) =>
      sharp({ create: { width: 20, height: 20, channels: 3, background } }).png().toBuffer();
    const animated = await sharp([await frame('#ff0000'), await frame('#0000ff')], { join: { animated: true } })
      .gif()
      .toBuffer();
    expect((await sharp(animated, { animated: true }).metadata()).pages).toBe(2);

    const cleaned = await cleanFile(animated);
    expect([cleaned.width, cleaned.height]).toEqual([20, 20]);
    expect((await sharp(cleaned.data).stats()).dominant.r).toBeGreaterThan(200);
  });

  it('keep a recording as sent, and take none as a portrait', async () => {
    const cleaned = await cleanFile(mp3Sound());
    expect(cleaned).toMatchObject({ kind: 'AUDIO', contentType: 'audio/mpeg', width: null, versions: [] });
    expect(Buffer.compare(cleaned.data, mp3Sound())).toBe(0);
    await expect(cleanPortrait(mp3Sound())).rejects.toMatchObject({ code: 'unsupported_file' });
  });

  it('are refused with the reason, when their sender can do something about it', async () => {
    await expect(cleanFile(mp4File('heic'))).rejects.toMatchObject({ statusCode: 400, code: 'heic_image' });
    await expect(
      cleanFile(officeFile('word/document.xml', { 'word/vbaProject.bin': '' })),
    ).rejects.toMatchObject({ statusCode: 400, code: 'document_with_macros' });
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
