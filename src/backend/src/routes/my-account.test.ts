import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { disguisedText, formWithFile, onePagePdf, phonePhoto, smallPng } from '../content/fixtures/files.js';
import { currentFirstYear } from '../reference/school-years.js';
import { applyRetention } from '../retention/retention.js';
import {
  call,
  insertAccount,
  insertBureauMember,
  insertMandateHolder,
  insertMedia,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/my-account';

interface MyAccount {
  name: string;
  email: string;
  role: string;
  hasFamily: boolean;
  isBureauMember: boolean;
  mandates: { id: string; schoolYear: string; isCurrent: boolean; displayConsent: boolean }[];
  photo: { id: string; width: number; height: number; fileName: string | null } | null;
}

describe('« Mon compte »', () => {
  let context: TestContext;
  let camille: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertBureauMember(context, 'camille');
    camille = await signIn(context, 'camille@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const read = async (cookie = camille) => (await call(context, cookie, { url: URL })).json<MyAccount>();
  const send = (data: Buffer, cookie = camille, url = `${URL}/photo`) =>
    call(context, cookie, { method: 'PUT', url, ...formWithFile('Camille Martin.jpg', data) });
  const consent = (id: string, displayConsent: boolean, cookie = camille) =>
    call(context, cookie, { method: 'PUT', url: `${URL}/mandates/${id}/display-consent`, payload: { displayConsent } });
  const team = async () => (await call(context, null, { url: '/api/public/team' })).json<{ bureau: { name: string | null; photoId: string | null }[] }>();

  it('shows the account, its rights and its open mandates only', async () => {
    const { db } = context.app;
    const past = await db.schoolYear.create({ data: { firstYear: currentFirstYear() - 1 } });
    const next = await db.schoolYear.create({ data: { firstYear: currentFirstYear() + 1 } });
    const shared = { guardianId: 'camille', function: 'SECRETARY', body: 'BUREAU', position: 1 } as const;
    await db.mandate.create({ data: { id: 'past', schoolYearId: past.id, ...shared } });
    await db.mandate.create({ data: { id: 'next', schoolYearId: next.id, ...shared } });
    await db.mandate.create({ data: { id: 'ended', schoolYearId: 'current-year', endedAt: new Date(), ...shared } });

    const account = await read();
    expect(account).toMatchObject({ name: 'Personne camille', email: 'camille@example.org', role: 'READER', isBureauMember: true, hasFamily: false, photo: null });
    expect(account.mandates.map(({ id, isCurrent }) => [id, isCurrent])).toEqual([['camille', true], ['next', false]]);
  });

  it('changes one’s name, and neither the address nor the role', async () => {
    const patch = (payload: object) => call(context, camille, { method: 'PATCH', url: URL, payload });
    expect((await patch({ name: '  Camille Martin ' })).statusCode).toBe(204);
    expect((await patch({ name: '   ' })).statusCode).toBe(400);
    await patch({ name: 'Camille Martin', role: 'ADMIN', email: 'autre@example.org' });
    expect(await read()).toMatchObject({ name: 'Camille Martin', email: 'camille@example.org', role: 'READER' });

    const log = JSON.stringify(await context.app.db.auditLog.findMany());
    expect(log).toContain('Compte modifié');
    expect(log).not.toContain('Martin');
  });

  it('shows the name and the photo on the team page with the consent only, taken back at will', async () => {
    expect((await send(await phonePhoto())).statusCode).toBe(204);
    expect((await team()).bureau).toMatchObject([{ name: null, photoId: null }]);

    expect((await consent('camille', true)).statusCode).toBe(204);
    const { photo, mandates } = await read();
    expect(mandates[0]?.displayConsent).toBe(true);
    expect((await team()).bureau).toMatchObject([{ name: 'Personne camille', photoId: photo?.id }]);

    expect((await consent('camille', false)).statusCode).toBe(204);
    expect((await team()).bureau).toMatchObject([{ name: null, photoId: null }]);
  });

  it('refuses the consent for someone else’s mandate, or for one that ended', async () => {
    await insertMandateHolder(context, 'robin', { function: 'BOARD_MEMBER', body: 'BOARD' });
    expect((await consent('robin', true)).statusCode).toBe(404);
    await context.app.db.mandate.update({ where: { id: 'camille' }, data: { endedAt: new Date() } });
    expect((await consent('camille', true)).statusCode).toBe(404);
    expect(await context.app.db.mandate.count({ where: { displayConsentAt: { not: null } } })).toBe(0);
  });

  it('cuts the photo to a small square, without its metadata nor its name', async () => {
    await send(await phonePhoto());
    const { photo } = await read();
    expect(photo).toMatchObject({ width: 800, height: 800, fileName: null });
    const file = await call(context, null, { url: `/api/media/${photo?.id}/file` });
    expect((await sharp(file.rawPayload).metadata()).exif).toBeUndefined();
    expect(JSON.stringify(await context.app.db.media.findMany({ omit: { data: true } }))).not.toContain('Martin');
  });

  it('erases the photo it replaces, and the last one when removed', async () => {
    const { db } = context.app;
    await send(await smallPng());
    const first = (await read()).photo?.id;
    await send(await smallPng(500, 500));
    const second = (await read()).photo?.id;
    expect(second).not.toBe(first);
    expect(await db.media.findMany({ select: { id: true } })).toEqual([{ id: second }]);

    expect((await call(context, camille, { method: 'DELETE', url: `${URL}/photo` })).statusCode).toBe(204);
    expect((await read()).photo).toBeNull();
    expect(await db.media.count()).toBe(0);
  });

  it('leaves in the library an image an editor chose there', async () => {
    const { db } = context.app;
    await insertMedia(context, 'portrait');
    await db.mandate.update({ where: { id: 'camille' }, data: { photoId: 'portrait' } });
    await db.mediaUse.create({ data: { mediaId: 'portrait', contentKind: 'MANDATE', contentId: 'camille' } });
    await send(await smallPng());
    expect(await db.media.count({ where: { id: 'portrait' } })).toBe(1);
    expect(await db.mediaUse.count({ where: { mediaId: 'portrait' } })).toBe(0);
  });

  it('erases the photo once its mandate is over, and not before', async () => {
    const { db } = context.app;
    await send(await smallPng());
    expect(await applyRetention(db)).toMatchObject({ portraits: 0 });
    expect((await read()).photo).not.toBeNull();

    await db.mandate.update({ where: { id: 'camille' }, data: { endedAt: new Date() } });
    expect(await applyRetention(db)).toMatchObject({ portraits: 1 });
    expect(await db.media.count()).toBe(0);
    expect(await db.mandate.findUniqueOrThrow({ where: { id: 'camille' } })).toMatchObject({ photoId: null });
  });

  it('erases the photo when the school year ends, and keeps an image of the library', async () => {
    const { db } = context.app;
    await send(await smallPng());
    await insertMedia(context, 'chosen');
    const nextYear = new Date(Date.UTC(currentFirstYear() + 1, 9, 1));
    expect(await applyRetention(db, nextYear)).toMatchObject({ portraits: 1 });
    expect(await db.media.findMany({ select: { id: true } })).toEqual([{ id: 'chosen' }]);
  });

  it('refuses what is not an image, and a photo that no page would show', async () => {
    for (const data of [disguisedText(), onePagePdf()]) {
      expect((await send(data)).json()).toMatchObject({ error: 'unsupported_file' });
    }
    await insertAccount(context, 'parent', 'READER');
    const parent = await signIn(context, 'parent@example.org');
    expect((await send(await smallPng(), parent)).json()).toMatchObject({ error: 'no_mandate' });
    expect(await context.app.db.media.count()).toBe(0);
  });

  it('closes every session of the account, and no other', async () => {
    const elsewhere = await signIn(context, 'camille@example.org');
    await insertAccount(context, 'editor', 'EDITOR');
    const editor = await signIn(context, 'editor@example.org');
    expect((await call(context, camille, { method: 'POST', url: `${URL}/sign-out-everywhere` })).statusCode).toBe(204);
    for (const [cookie, status] of [[camille, 401], [elsewhere, 401], [editor, 200]] as const) {
      expect((await call(context, cookie, { url: '/api/session' })).statusCode).toBe(status);
    }
  });

  describe('for an administrator', () => {
    const PHOTO = '/api/accounts/camille/photo';
    let admin: string;

    beforeEach(async () => {
      await insertAccount(context, 'admin', 'ADMIN');
      admin = await signIn(context, 'admin@example.org');
    });

    it('replaces and removes the photo of someone else', async () => {
      await send(await smallPng());
      const own = (await read()).photo?.id;
      expect((await send(await smallPng(400, 400), admin, PHOTO)).statusCode).toBe(204);
      const shown = (await call(context, admin, { url: PHOTO })).json<{ hasMandate: boolean; photo: { id: string } }>();
      expect(shown.hasMandate).toBe(true);
      expect(shown.photo.id).not.toBe(own);
      expect((await read()).photo?.id).toBe(shown.photo.id);

      expect((await call(context, admin, { method: 'DELETE', url: PHOTO })).statusCode).toBe(204);
      expect((await read()).photo).toBeNull();
      expect(await context.app.db.auditLog.count({ where: { authorId: 'admin', summary: 'Mandat modifié : photo' } })).toBe(2);
    });

    it('is told when the person holds no mandate', async () => {
      const url = '/api/accounts/admin/photo';
      expect((await call(context, admin, { url })).json()).toEqual({ hasMandate: false, photo: null });
      expect((await send(await smallPng(), admin, url)).json()).toMatchObject({ error: 'no_mandate' });
    });
  });
});
