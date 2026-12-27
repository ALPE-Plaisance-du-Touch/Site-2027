import { describe, expect, it } from 'vitest';
import {
  avifImage,
  disguisedText,
  gifImage,
  mp3Sound,
  mp4File,
  officeFile,
  oggSound,
  onePagePdf,
  openDocument,
  phonePhoto,
  smallPng,
  tiffImage,
  wavSound,
  webpImage,
  zipOf,
} from './fixtures/files.js';
import { recognise } from './formats.js';

const SOUND: [string, string] = ['soun', 'mp4a'];

describe('the format of a file', () => {
  it('is read from its bytes', async () => {
    const files: [string, Buffer][] = [
      ['jpeg', await phonePhoto()],
      ['png', await smallPng()],
      ['webp', await webpImage()],
      ['gif', await gifImage()],
      ['avif', await avifImage()],
      ['tiff', await tiffImage()],
      ['pdf', onePagePdf()],
      ['docx', officeFile('word/document.xml')],
      // As Word on the web names it.
      ['docx', officeFile('word/document2.xml')],
      ['xlsx', officeFile('xl/workbook.xml')],
      ['pptx', officeFile('ppt/presentation.xml')],
      ['odt', openDocument('text')],
      ['ods', openDocument('spreadsheet')],
      ['odp', openDocument('presentation')],
      ['mp3', mp3Sound()],
      ['m4a', mp4File('M4A ', [SOUND])],
      // As Android phones record.
      ['m4a', mp4File('mp42', [SOUND])],
      ['ogg', oggSound()],
      ['ogg', oggSound('\u0001vorbis')],
      ['wav', wavSound()],
    ];
    for (const [format, data] of files) expect(recognise(data)).toBe(format);
  });

  it('is unknown for what the site does not take', () => {
    const files: Record<string, Buffer> = {
      text: disguisedText(),
      empty: Buffer.alloc(0),
      svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
      'old Word': Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      'plain archive': zipOf({ 'virus.exe': 'MZ' }),
      'archive cut short': officeFile('word/document.xml').subarray(0, 90),
      'binary workbook': officeFile('xl/workbook.bin'),
      'OpenDocument drawing': openDocument('graphics'),
      'film': mp4File('isom', [SOUND, ['vide', 'avc1']]),
      'sound no browser plays': mp4File('3gp4', [['soun', 'samr']]),
      'MP4 without track': mp4File('isom'),
      'Ogg film': oggSound('\u0080theora'),
      'compressed WAV': wavSound(2),
      'one MP3 frame': mp3Sound().subarray(0, 30 + 417),
    };
    for (const [name, data] of Object.entries(files)) expect(recognise(data), name).toBeNull();
  });

  it('is refused with a reason for a document with macros, and for a HEIC photo', () => {
    for (const [part, macro] of [
      ['word/document.xml', 'word/vbaProject.bin'],
      ['xl/workbook.xml', 'xl/macrosheets/sheet1.xml'],
      ['ppt/presentation.xml', 'ppt/activeX/activeX1.xml'],
    ] as const) {
      expect(recognise(officeFile(part, { [macro]: '' })), macro).toBe('macros');
    }
    expect(recognise(openDocument('text', { 'Basic/Standard/Module1.xml': '' }))).toBe('macros');
    expect(recognise(openDocument('text', { 'Scripts/python/essai.py': '' }))).toBe('macros');
    // The empty library LibreOffice may write.
    expect(recognise(openDocument('text', { 'Basic/Standard/script-lb.xml': '' }))).toBe('odt');
    expect(recognise(mp4File('heic'))).toBe('heic');
  });

  it('never fails on a file cut anywhere', async () => {
    for (const file of [
      officeFile('word/document.xml'),
      openDocument('text'),
      mp4File('M4A ', [SOUND]),
      mp3Sound().subarray(0, 600),
      oggSound(),
      wavSound().subarray(0, 200),
    ]) {
      for (let length = 0; length < file.length; length += 1) {
        expect(() => recognise(file.subarray(0, length))).not.toThrow();
        // The same bytes, one of them spoilt.
        const spoilt = Buffer.from(file);
        spoilt[length] = 0xff;
        expect(() => recognise(spoilt)).not.toThrow();
      }
    }
  });
});
