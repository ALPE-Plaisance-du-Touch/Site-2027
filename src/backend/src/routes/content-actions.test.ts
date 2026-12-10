import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertAccount, insertMedia, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/actions';

interface Action {
  id: string;
  name: string;
  slug: string;
  position: number;
  status: string;
  imageId: string | null;
  body: { type: 'doc'; content: object[] };
  keyFigures: { value: string; label: string; subLabel?: string | null }[];
  contactEmails: string[];
}

const BOURSE = {
  name: 'Bourse aux vêtements',
  slug: 'bourse-aux-vetements',
  summary: 'Deux fois par an, des vêtements d’enfants à petits prix.',
};

describe('actions', () => {
  let context: TestContext;
  let editor: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
    await insertMedia(context, 'portants', { altText: 'Des portants de vêtements' });
    await insertMedia(context, 'affiche');
    await insertMedia(context, 'programme', { kind: 'DOCUMENT' });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, editor, { method: 'POST', url: URL, payload });
  const created = async (payload: object) => {
    const response = await create(payload);
    expect(response.statusCode).toBe(201);
    return response.json<Action>();
  };
  const change = (id: string, payload: object) =>
    call(context, editor, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const post = (id: string, verb: string, payload?: object) =>
    call(context, editor, { method: 'POST', url: `${URL}/${id}/${verb}`, ...(payload && { payload }) });
  const uses = async () =>
    (await context.app.db.mediaUse.findMany({ orderBy: { mediaId: 'asc' } })).map(
      ({ mediaId, contentKind }) => `${contentKind}:${mediaId}`,
    );

  it('keep their summary, key figures, contact addresses, image and page', async () => {
    const action = await created({
      ...BOURSE,
      imageId: 'portants',
      body: '## Comment ça marche\n\n[Le programme](/api/media/programme/file)',
      keyFigures: [
        { value: '1 200', label: 'articles vendus', subLabel: 'à la dernière édition' },
        { value: '40', label: 'bénévoles' },
      ],
      contactEmails: ['Bourse@Example.org', 'bourse@example.org', 'tresorerie@example.org'],
    });

    expect(action).toMatchObject({
      ...BOURSE,
      status: 'DRAFT',
      position: 1,
      imageId: 'portants',
      keyFigures: [
        { value: '1 200', label: 'articles vendus', subLabel: 'à la dernière édition' },
        { value: '40', label: 'bénévoles' },
      ],
      contactEmails: ['bourse@example.org', 'tresorerie@example.org'],
    });
    expect(action.body.content).toContainEqual({
      type: 'document',
      attrs: { mediaId: 'programme', label: 'Le programme' },
    });
    expect(await uses()).toEqual(['ACTION:portants', 'ACTION:programme']);

    const read = await call(context, editor, { url: `${URL}/${action.id}` });
    expect(read.json<Action>()).toEqual(action);
  });

  it('are listed in their order, which editors change', async () => {
    const bourse = await created(BOURSE);
    const forum = await created({ name: 'Forum des métiers', slug: 'forum-des-metiers', summary: 'Des métiers.' });

    await post(forum.id, 'move', { direction: 'up' });
    const listed = await call(context, editor, { url: URL });
    expect(listed.json<{ items: Action[] }>().items.map(({ id }) => id)).toEqual([forum.id, bourse.id]);
  });

  it('cannot be published with a card image lacking alt text', async () => {
    const action = await created({ ...BOURSE, imageId: 'affiche' });

    const refused = await post(action.id, 'publish');
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'missing_alt_text' });
    expect(refused.json<{ message: string }>().message).toContain('affiche');

    await change(action.id, { imageId: 'portants' });
    expect((await post(action.id, 'publish')).json<Action>().status).toBe('PUBLISHED');
  });

  it.each([
    ['five key figures', { keyFigures: Array.from({ length: 5 }, () => ({ value: '1', label: 'x' })) }, 'keyFigures'],
    ['an invalid contact address', { contactEmails: ['pas une adresse'] }, 'contactEmails/0'],
    ['a document as image', { imageId: 'programme' }, 'imageId'],
  ])('refuse %s, naming the field', async (_case, fields, field) => {
    const response = await create({ ...BOURSE, ...fields });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toContain(field);
  });

  it('have their own address', async () => {
    await created(BOURSE);
    const response = await create({ ...BOURSE, name: 'Autre' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'slug_taken' });
  });

  it('are deleted with the uses of their files', async () => {
    const action = await created({ ...BOURSE, imageId: 'portants' });

    const deleted = await call(context, editor, { method: 'DELETE', url: `${URL}/${action.id}` });
    expect(deleted.statusCode).toBe(204);
    expect(await uses()).toEqual([]);
    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'ACTION', action: 'DELETE' } });
    expect(line).toMatchObject({ objectId: action.id, summary: 'Action supprimée' });
  });
});
