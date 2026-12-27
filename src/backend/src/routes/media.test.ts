import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  disguisedText,
  formWithFile,
  mp3Sound,
  officeFile,
  onePagePdf,
  phonePhoto,
  smallPng,
} from '../content/fixtures/files.js';
import { call, callWithToken, createToken, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/media';

interface Media {
  id: string;
  kind: string;
  fileName: string;
  contentType: string;
  size: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  transcript: string | null;
  caption: string | null;
  credit: string | null;
  peopleConsent: boolean;
  uploadedBy: { id: string; name: string } | null;
  versions: { width: number; height: number }[];
}

describe('media library', () => {
  let context: TestContext;
  let editor: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const upload = (fileName: string, data: Buffer, type?: string) =>
    call(context, editor, { method: 'POST', url: URL, ...formWithFile(fileName, data, type) });
  const uploaded = async (fileName: string, data: Buffer) => {
    const response = await upload(fileName, data);
    expect(response.statusCode).toBe(201);
    return response.json<Media>();
  };
  const change = (id: string, payload: object) =>
    call(context, editor, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const list = async (query: Record<string, string> = {}) =>
    (await call(context, editor, { url: URL, query })).json<{
      items: Media[];
      total: number;
      imagesWithoutAltText: number;
    }>();
  const auditLines = () => context.app.db.auditLog.findMany({ where: { objectType: 'MEDIA' } });

  it('take a photo without its place or device, upright, with smaller copies', async () => {
    const media = await uploaded('IMG_0042.jpg', await phonePhoto());

    expect(media).toMatchObject({
      kind: 'IMAGE',
      fileName: 'IMG_0042.jpg',
      contentType: 'image/jpeg',
      width: 2000,
      height: 3000,
      altText: null,
      uploadedBy: { id: 'editor' },
    });
    expect(media.versions.map(({ width }) => width)).toEqual([480, 960, 1600]);

    const file = await call(context, null, { url: `${URL}/${media.id}/file` });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
    expect(file.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(file.headers['content-disposition']).toBeUndefined();
    const stored = await sharp(file.rawPayload).metadata();
    expect(stored.exif).toBeUndefined();
    expect([stored.width, stored.height]).toEqual([2000, 3000]);
    expect(Number(file.headers['content-length'])).toBe(media.size);

    const copy = await call(context, null, { url: `${URL}/${media.id}/960` });
    expect(copy.headers['content-type']).toBe('image/webp');
    expect((await sharp(copy.rawPayload).metadata()).width).toBe(960);

    // The log names the file by its identifier only: its name may name someone.
    const [line] = await auditLines();
    expect(line).toMatchObject({ action: 'CREATE', objectId: media.id, authorId: 'editor' });
    expect(JSON.stringify(line)).not.toContain('IMG_0042');
  });

  it('take a PDF as sent, served as a download', async () => {
    const media = await uploaded('Compte rendu AG.pdf', onePagePdf());

    expect(media).toMatchObject({ kind: 'DOCUMENT', contentType: 'application/pdf', width: null });
    const file = await call(context, null, { url: `${URL}/${media.id}/file` });
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['content-disposition']).toBe(
      "attachment; filename*=UTF-8''Compte%20rendu%20AG.pdf",
    );
    expect(Buffer.compare(file.rawPayload, onePagePdf())).toBe(0);
  });

  it('take a Word document, saved under a name that says what it is', async () => {
    const data = officeFile('word/document.xml');
    const media = await uploaded('Compte rendu.html', data);

    expect(media).toMatchObject({
      kind: 'DOCUMENT',
      fileName: 'Compte rendu.html.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const file = await call(context, null, { url: `${URL}/${media.id}/file` });
    expect(file.headers['content-disposition']).toMatch(/^attachment; .*\.docx$/);
    expect(Buffer.compare(file.rawPayload, data)).toBe(0);
    expect((await uploaded('Ordre du jour.DOCX', data)).fileName).toBe('Ordre du jour.DOCX');
  });

  it('take a recording, played whole or by parts', async () => {
    const data = mp3Sound();
    const media = await uploaded('interview.mp3', data);
    expect(media).toMatchObject({ kind: 'AUDIO', contentType: 'audio/mpeg', transcript: null });
    expect((await auditLines())[0]?.summary).toBe('Enregistrement sonore ajouté à la médiathèque');
    const read = (range?: string) =>
      call(context, null, { url: `${URL}/${media.id}/file`, headers: range ? { range } : {} });

    const whole = await read();
    expect(whole.statusCode).toBe(200);
    expect(whole.headers).toMatchObject({
      'content-type': 'audio/mpeg',
      'accept-ranges': 'bytes',
      'content-disposition': "inline; filename*=UTF-8''interview.mp3",
    });
    expect(Buffer.compare(whole.rawPayload, data)).toBe(0);

    const last = data.length - 1;
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1],
      ['bytes=100-', 100, last],
      ['bytes=100-999999', 100, last],
      ['bytes=-10', last - 9, last],
    ] as const) {
      const part = await read(range);
      expect(part.statusCode, range).toBe(206);
      expect(part.headers['content-range']).toBe(`bytes ${start}-${end}/${data.length}`);
      expect(Number(part.headers['content-length'])).toBe(end - start + 1);
      expect(Buffer.compare(part.rawPayload, data.subarray(start, end + 1))).toBe(0);
    }

    for (const range of [`bytes=${data.length}-`, 'bytes=-0']) {
      const beyond = await read(range);
      expect(beyond.statusCode, range).toBe(416);
      expect(beyond.headers['content-range']).toBe(`bytes */${data.length}`);
      expect(beyond.headers['cache-control']).toBeUndefined();
    }
    // What is not understood, or asks for several parts, gets the whole file.
    for (const range of ['bytes=5-2', 'bytes=0-1,4-5', 'lines=1-2']) expect((await read(range)).statusCode, range).toBe(200);
  });

  it('keep the transcript of a recording, found again by its words', async () => {
    const { id } = await uploaded('interview.mp3', mp3Sound());
    expect((await change(id, { transcript: 'Bonjour à toutes et à tous.' })).json()).toMatchObject({
      transcript: 'Bonjour à toutes et à tous.',
    });
    expect((await list({ kind: 'AUDIO', search: 'toutes' })).total).toBe(1);
    const update = (await auditLines()).find(({ action }) => action === 'UPDATE');
    expect(update?.summary).toBe('Fichier modifié : transcription');
    expect((await change(id, { transcript: 'x'.repeat(20_001) })).statusCode).toBe(400);
  });

  it('refuse a file that is not what it claims, and keep nothing of it', async () => {
    const response = await upload('photo.jpg', disguisedText(), 'image/jpeg');

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'unsupported_file' });
    expect(await context.app.db.media.count()).toBe(0);
    expect(await auditLines()).toEqual([]);
  });

  it('refuse a file over 10 MB', async () => {
    const tooBig = Buffer.concat([onePagePdf(), Buffer.alloc(10 * 1024 * 1024)]);
    const response = await upload('gros.pdf', tooBig);

    expect(response.statusCode).toBe(413);
    expect(response.json()).toMatchObject({ error: 'file_too_large' });
    expect(await context.app.db.media.count()).toBe(0);
  });

  it('refuse a request that holds no file', async () => {
    const response = await call(context, editor, { method: 'POST', url: URL, payload: {} });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'not_multipart' });
  });

  it('keep the texts and consent an editor gives, and log which ones changed', async () => {
    const { id } = await uploaded('sortie.png', await smallPng());

    const response = await change(id, {
      altText: '  Des enfants devant le collège  ',
      caption: 'Sortie de juin',
      credit: 'ALPE',
      peopleConsent: true,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      altText: 'Des enfants devant le collège',
      caption: 'Sortie de juin',
      credit: 'ALPE',
      peopleConsent: true,
    });
    const update = (await auditLines()).find(({ action }) => action === 'UPDATE');
    expect(update?.summary).toBe(
      'Fichier modifié : texte alternatif, légende, crédit, accord des personnes',
    );
    expect(JSON.stringify(update)).not.toContain('enfants');

    expect((await change(id, { caption: 'Sortie de juin' })).statusCode).toBe(200);
    expect(await auditLines()).toHaveLength(2);
    expect((await change(id, { altText: '   ' })).statusCode).toBe(400);
  });

  it('are listed newest first, searched and filtered', async () => {
    const photo = await uploaded('sortie.png', await smallPng());
    await change(photo.id, { caption: 'Bourse aux vêtements' });
    await uploaded('programme.pdf', onePagePdf());
    await uploaded('affiche.png', await smallPng());

    const all = await list();
    expect(all.items.map(({ fileName }) => fileName)).toEqual([
      'affiche.png',
      'programme.pdf',
      'sortie.png',
    ]);
    expect(all.imagesWithoutAltText).toBe(2);
    expect((await list({ search: 'bourse' })).items.map(({ fileName }) => fileName)).toEqual([
      'sortie.png',
    ]);
    expect((await list({ kind: 'DOCUMENT' })).total).toBe(1);

    await change(photo.id, { altText: 'Un stand' });
    const missing = await list({ withoutAltText: 'true' });
    expect(missing.items.map(({ fileName }) => fileName)).toEqual(['affiche.png']);
    expect(missing.imagesWithoutAltText).toBe(1);
  });

  it('cannot be deleted while a content uses them', async () => {
    const { id } = await uploaded('sortie.png', await smallPng());
    await context.app.db.news.create({ data: { id: 'article', title: 'La sortie', slug: 'sortie', body: {} } });
    await context.app.db.mediaUse.createMany({
      data: [
        { mediaId: id, contentKind: 'NEWS', contentId: 'article' },
        { mediaId: id, contentKind: 'PAGE', contentId: 'gone' },
      ],
    });

    // Named for the editor; a use whose content is gone has no title.
    const detail = await call(context, editor, { url: `${URL}/${id}` });
    expect(detail.json()).toMatchObject({
      uses: [
        { kind: 'PAGE', id: 'gone', title: null },
        { kind: 'NEWS', id: 'article', title: 'La sortie' },
      ],
    });

    const refused = await call(context, editor, { method: 'DELETE', url: `${URL}/${id}` });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'media_in_use' });
    expect(await context.app.db.media.count()).toBe(1);

    await context.app.db.mediaUse.deleteMany();
    const deleted = await call(context, editor, { method: 'DELETE', url: `${URL}/${id}` });
    expect(deleted.statusCode).toBe(204);
    expect(await context.app.db.mediaVersion.count()).toBe(0);
    expect((await call(context, null, { url: `${URL}/${id}/file` })).statusCode).toBe(404);
  });

  it('answer 404 for a copy that does not exist, 400 for a width never made', async () => {
    const { id } = await uploaded('petite.png', await smallPng());

    expect((await call(context, null, { url: `${URL}/${id}/480` })).statusCode).toBe(404);
    expect((await call(context, null, { url: `${URL}/${id}/500` })).statusCode).toBe(400);
  });

  it('take a file and its description from a token with media:write, named in the log', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    const { token, id: tokenId } = await createToken(context, admin, ['media:write']);
    const { token: content } = await createToken(context, admin, ['content:write', 'content:read']);
    const send = (key: string, fileName: string, data: Buffer) =>
      callWithToken(context, key, { method: 'POST', url: URL, ...formWithFile(fileName, data) });

    const photo = await send(token, 'IMG_0042.jpg', await phonePhoto());
    expect(photo.statusCode, photo.body).toBe(201);
    const image = photo.json<Media>();
    expect(image).toMatchObject({ kind: 'IMAGE', contentType: 'image/jpeg', width: 2000, height: 3000, uploadedBy: null });
    expect(image.versions.map(({ width }) => width)).toEqual([480, 960, 1600]);
    // Cleaned as from the back-office: no metadata left.
    const stored = await call(context, null, { url: `${URL}/${image.id}/file` });
    expect((await sharp(stored.rawPayload).metadata()).exif).toBeUndefined();

    const pdf = await send(token, 'Compte rendu.pdf', onePagePdf());
    expect(pdf.json<Media>()).toMatchObject({ kind: 'DOCUMENT', contentType: 'application/pdf' });

    const described = await callWithToken(context, token, { method: 'PATCH', url: `${URL}/${image.id}`, payload: { altText: 'Sortie au parc' } });
    expect(described.json<Media>().altText).toBe('Sortie au parc');
    const lines = await auditLines();
    expect(lines.map(({ authorType, authorId }) => [authorType, authorId])).toEqual(Array(3).fill(['TOKEN', tokenId]));

    // Without the scope, as before; and the token still cannot read or delete.
    expect((await send(content, 'autre.pdf', onePagePdf())).statusCode).toBe(403);
    expect((await callWithToken(context, token, { url: URL })).statusCode).toBe(403);
    expect((await callWithToken(context, token, { method: 'DELETE', url: `${URL}/${image.id}` })).statusCode).toBe(403);
  });
});
