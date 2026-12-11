import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  call,
  insertAccount,
  insertMedia,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/schools';

const MIDDLE = {
  shortName: 'Jules Verne',
  fullName: 'Collège Jules Verne',
  slug: 'college-jules-verne',
  type: 'MIDDLE',
  town: 'Plaisance du Touch',
};
const PRIMARY = {
  shortName: 'La Rivière',
  fullName: 'École primaire La Rivière',
  slug: 'la-riviere',
  type: 'PRIMARY',
  town: 'Plaisance du Touch',
};

interface School {
  id: string;
  shortName: string;
  attachedTo: { id: string; shortName: string } | null;
}

describe('schools', () => {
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

  const create = (payload: object) => call(context, editor, { method: 'POST', url: URL, payload });
  const change = (id: string, payload: object) =>
    call(context, editor, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const remove = (id: string) => call(context, editor, { method: 'DELETE', url: `${URL}/${id}` });
  const idOf = async (payload: object) => (await create(payload)).json<School>().id;
  /** Everything a refusal must leave as it was. */
  const snapshot = async () => ({
    schools: await context.app.db.school.findMany({ orderBy: { slug: 'asc' } }),
    lines: await context.app.db.auditLog.count(),
  });

  async function names(query: Record<string, string> = {}) {
    const response = await call(context, editor, { url: URL, query });
    return response.json<{ items: School[] }>().items.map(({ shortName }) => shortName);
  }

  it('need only their names, type and town', async () => {
    const response = await create(PRIMARY);

    expect(response.statusCode).toBe(201);
    const created = response.json<School>();
    expect(created).toEqual({
      ...PRIMARY,
      id: expect.any(String),
      active: true,
      attachedTo: null,
      helloAssoLabel: null,
      postalAddress: null,
      phone: null,
      email: null,
      website: null,
      headName: null,
      hours: null,
      photoId: null,
      information: null,
      size: null,
    });
    const read = await call(context, editor, { url: `${URL}/${created.id}` });
    expect(read.json()).toEqual(created);
  });

  it('keep their public details, without the spaces around them', async () => {
    const details = {
      postalAddress: '1 rue de l’École\n31830 Plaisance du Touch',
      phone: '05 00 00 00 00',
      email: 'ecole@example.org',
      website: 'https://ecole.example.org/accueil',
      hours: '9h00 à 12h00, puis 14h10 à 16h30',
      size: '5 classes',
    };

    const response = await create({ ...PRIMARY, ...details, headName: '  Dominique Exemple ' });

    expect(response.json()).toMatchObject({ ...details, headName: 'Dominique Exemple' });
  });

  it('are listed by name, type, state and text', async () => {
    const attachedToId = await idOf(MIDDLE);
    await create({ ...PRIMARY, attachedToId });
    await create({ ...PRIMARY, shortName: 'Daudet', slug: 'daudet', type: 'ELEMENTARY' });
    await create({ ...PRIMARY, shortName: 'Pommes', slug: 'pommes', type: 'NURSERY', active: false });

    expect(await names()).toEqual(['Daudet', 'Jules Verne', 'La Rivière', 'Pommes']);
    // A primary school is both a nursery and an elementary school.
    expect(await names({ type: 'NURSERY' })).toEqual(['La Rivière', 'Pommes']);
    expect(await names({ type: 'ELEMENTARY' })).toEqual(['Daudet', 'La Rivière']);
    expect(await names({ type: 'PRIMARY' })).toEqual(['La Rivière']);
    expect(await names({ type: 'NURSERY', active: 'true' })).toEqual(['La Rivière']);
    expect(await names({ active: 'false' })).toEqual(['Pommes']);
    expect(await names({ search: 'collège jules' })).toEqual(['Jules Verne']);
  });

  it('are attached to a middle school, and a middle school to a high school', async () => {
    const high = await idOf({ ...MIDDLE, shortName: 'Lycée', slug: 'lycee', type: 'HIGH' });
    const middle = await idOf({ ...MIDDLE, attachedToId: high });
    const primary = await create({ ...PRIMARY, attachedToId: middle });
    const primaryId = primary.json<School>().id;

    expect(primary.json<School>().attachedTo).toEqual({ id: middle, shortName: 'Jules Verne' });
    const before = await snapshot();
    const refused = [
      await change(primaryId, { attachedToId: high }),
      await change(middle, { attachedToId: primaryId }),
      await change(middle, { attachedToId: middle }),
      await change(high, { attachedToId: middle }),
      await change(primaryId, { attachedToId: 'unknown' }),
      // Its own attachment would no longer be allowed.
      await change(primaryId, { type: 'MIDDLE' }),
      await create({ ...PRIMARY, slug: 'autre', attachedToId: high }),
    ];
    expect(refused.map((response) => [response.statusCode, response.json().error])).toEqual(
      refused.map(() => [409, 'invalid_attachment']),
    );
    expect(await snapshot()).toEqual(before);

    const detached = await change(primaryId, { attachedToId: null });
    expect(detached.json<School>().attachedTo).toBeNull();
  });

  it('keep their type while others are attached to them', async () => {
    const middle = await idOf(MIDDLE);
    const primary = await idOf({ ...PRIMARY, attachedToId: middle });
    const before = await snapshot();

    const refused = await change(middle, { type: 'NURSERY' });

    expect([refused.statusCode, refused.json().error]).toEqual([409, 'has_attached_schools']);
    expect(await snapshot()).toEqual(before);
    await change(primary, { attachedToId: null });
    expect((await change(middle, { type: 'NURSERY' })).statusCode).toBe(200);
  });

  it('never end up attached to a wrong type, even with simultaneous changes', async () => {
    const middle = await idOf(MIDDLE);
    const primary = await idOf(PRIMARY);

    const responses = await Promise.all([
      change(primary, { attachedToId: middle }),
      change(middle, { type: 'NURSERY' }),
    ]);

    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([200, 409]);
  });

  it('have their own address and HelloAsso label', async () => {
    await create({ ...PRIMARY, helloAssoLabel: 'La Rivière (primaire)' });
    const middle = await idOf(MIDDLE);
    const before = await snapshot();

    const errors = [
      await create({ ...MIDDLE, slug: PRIMARY.slug }),
      await change(middle, { slug: PRIMARY.slug }),
      await change(middle, { helloAssoLabel: 'La Rivière (primaire)' }),
    ].map((response) => [response.statusCode, response.json().error]);

    expect(errors).toEqual([
      [409, 'slug_taken'],
      [409, 'slug_taken'],
      [409, 'label_taken'],
    ]);
    expect(await snapshot()).toEqual(before);
    // Its own values are not taken from it.
    expect((await change(middle, { slug: MIDDLE.slug, town: 'Ailleurs' })).statusCode).toBe(200);
  });

  it.each([
    { website: 'javascript:alert(1)' },
    { website: 'ecole.example.org' },
    { website: 'https://' },
    { email: 'ecole' },
    { phone: 'appeler le matin' },
    { slug: 'La Rivière' },
    { type: 'UNIVERSITY' },
    { shortName: '   ' },
    { headName: '' },
  ])('refuse %o', async (wrong) => {
    expect((await create({ ...PRIMARY, ...wrong })).statusCode).toBe(400);
    expect((await snapshot()).schools).toEqual([]);
  });

  it('leave a line that names the school and nobody else', async () => {
    const id = await idOf({ ...PRIMARY, headName: 'Dominique Exemple', email: 'a@example.org' });
    await change(id, { headName: 'Claude Exemple', email: 'b@example.org', active: false });
    await change(id, { headName: 'Claude Exemple' });

    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: 'SCHOOL' },
      orderBy: { id: 'asc' },
    });

    expect(lines.map(({ summary }) => summary)).toEqual([
      'Établissement créé',
      'Établissement modifié : état, adresse e-mail, direction',
    ]);
    expect(lines[1]?.changes).toEqual([
      { field: 'active', from: 'true', to: 'false' },
      { field: 'email' },
      { field: 'headName' },
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/Exemple|example\.org/);

    await insertAccount(context, 'admin', 'ADMIN');
    const log = await call(context, await signIn(context, 'admin@example.org'), {
      url: '/api/audit-log',
      query: { objectType: 'SCHOOL' },
    });
    expect(log.json().items[0].object.name).toBe('La Rivière');
  });

  it('are deleted only when nothing is attached to them', async () => {
    const middle = await idOf(MIDDLE);
    const primary = await idOf({ ...PRIMARY, attachedToId: middle });
    const before = await snapshot();

    const refused = await remove(middle);

    expect([refused.statusCode, refused.json().error]).toEqual([409, 'school_in_use']);
    expect(await snapshot()).toEqual(before);
    expect((await remove(primary)).statusCode).toBe(204);
    expect((await remove(middle)).statusCode).toBe(204);
    expect((await snapshot()).schools).toEqual([]);
  });
  it('show a photo and additional information, recorded as uses of their files', async () => {
    await insertMedia(context, 'facade', { altText: 'La façade du collège' });
    await insertMedia(context, 'plan', { kind: 'DOCUMENT' });
    const id = await idOf(MIDDLE);

    const response = await change(id, {
      photoId: 'facade',
      information: '### Accès\n\nBus 32, arrêt Collège.\n\n[Le plan](/api/media/plan/file)',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      photoId: 'facade',
      information: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 3 } },
          { type: 'paragraph' },
          { type: 'document', attrs: { mediaId: 'plan', label: 'Le plan' } },
        ],
      },
    });
    const uses = await context.app.db.mediaUse.findMany({ where: { contentKind: 'SCHOOL' } });
    expect(uses.map(({ mediaId }) => mediaId).sort()).toEqual(['facade', 'plan']);
    const line = await context.app.db.auditLog.findFirst({ where: { action: 'UPDATE', objectId: id } });
    expect(line?.summary).toBe('Établissement modifié : photo, informations complémentaires');

    expect((await change(id, { photoId: 'plan' })).statusCode).toBe(400);
    expect((await change(id, { information: '# Titre' })).statusCode).toBe(400);

    const cleared = await change(id, { photoId: null, information: null });
    expect(cleared.json()).toMatchObject({ photoId: null, information: null });
    expect(await context.app.db.mediaUse.count()).toBe(0);
  });
});
