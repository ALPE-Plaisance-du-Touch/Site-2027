import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertBureauMember,
  insertMedia,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/pages';

interface Page {
  id: string;
  title: string;
  slug: string;
  path: string;
  parentId: string | null;
  position: number;
  depth?: number;
  state: string;
  status: string;
  publishedAt: string | null;
  body: { type: 'doc'; content: object[] };
  createdBy: { id: string; name: string } | null;
  updatedBy: { id: string; name: string } | null;
}

const image = (mediaId: string, decorative = false) => ({
  type: 'doc',
  content: [{ type: 'image', attrs: { mediaId, caption: null, decorative } }],
});

describe('pages', () => {
  let context: TestContext;
  let editor: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
    await insertMedia(context, 'with-alt', { altText: 'La cour de l’école' });
    await insertMedia(context, 'without-alt');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, editor, { method: 'POST', url: URL, payload });
  const created = async (payload: object) => {
    const response = await create(payload);
    expect(response.statusCode).toBe(201);
    return response.json<Page>();
  };
  const change = (id: string, payload: object) =>
    call(context, editor, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const post = (id: string, verb: string, payload?: object) =>
    call(context, editor, { method: 'POST', url: `${URL}/${id}/${verb}`, ...(payload && { payload }) });
  const list = async (query: Record<string, string> = {}) =>
    (await call(context, editor, { url: URL, query })).json<{ items: Page[] }>().items;
  const uses = () => context.app.db.mediaUse.findMany({ orderBy: { mediaId: 'asc' } });

  it('keep their tree, their order among sisters and their address', async () => {
    const association = await created({ title: 'L’association', slug: 'association' });
    const team = await created({ title: 'L’équipe', slug: 'equipe', parentId: association.id });
    const statutes = await created({ title: 'Statuts', slug: 'statuts', parentId: association.id });
    await created({ title: 'Mentions légales', slug: 'mentions-legales' });

    expect(team).toMatchObject({ path: '/association/equipe', position: 1, status: 'DRAFT' });
    expect(team.createdBy).toMatchObject({ id: 'editor' });
    expect(statutes.position).toBe(2);

    const moved = await post(statutes.id, 'move', { direction: 'up' });
    expect(moved.statusCode).toBe(200);
    expect((await list()).map(({ slug, depth }) => `${depth}:${slug}`)).toEqual([
      '0:association',
      '1:statuts',
      '1:equipe',
      '0:mentions-legales',
    ]);

    // Under a new parent, last among its new sisters.
    const rehomed = await change(team.id, { parentId: null });
    expect(rehomed.json<Page>()).toMatchObject({ path: '/equipe', position: 3 });
  });

  it('are published today, or scheduled for a later date', async () => {
    const page = await created({ title: 'Adhérer', slug: 'adherer' });

    const published = (await post(page.id, 'publish')).json<Page>();
    expect(published.status).toBe('PUBLISHED');
    expect(Date.now() - Date.parse(published.publishedAt ?? '')).toBeLessThan(60_000);

    const later = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const scheduled = (await post(page.id, 'publish', { publishedAt: later })).json<Page>();
    expect(scheduled).toMatchObject({ state: 'PUBLISHED', status: 'SCHEDULED', publishedAt: later });
    expect((await list({ status: 'SCHEDULED' })).map(({ id }) => id)).toEqual([page.id]);
    expect(await list({ status: 'PUBLISHED' })).toEqual([]);

    const draft = (await post(page.id, 'unpublish')).json<Page>();
    expect(draft).toMatchObject({ status: 'DRAFT', publishedAt: null });
  });

  it('cannot be published while they show an image without alt text, unless it is decorative', async () => {
    const page = await created({ title: 'Galerie', slug: 'galerie', body: image('without-alt') });

    const refused = await post(page.id, 'publish');
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'missing_alt_text' });
    expect(refused.json<{ message: string }>().message).toContain('without-alt');
    expect((await list({ status: 'DRAFT' })).map(({ id }) => id)).toEqual([page.id]);

    await change(page.id, { body: image('without-alt', true) });
    expect((await post(page.id, 'publish')).statusCode).toBe(200);

    // Published, it stays publishable: the share image needs its alt text too.
    const kept = await change(page.id, { shareImageId: 'without-alt' });
    expect(kept.statusCode).toBe(409);
    expect((await change(page.id, { shareImageId: 'with-alt' })).statusCode).toBe(200);
  });

  it('cannot be published while they play a recording without transcript', async () => {
    await insertMedia(context, 'interview', { kind: 'AUDIO' });
    const body = { type: 'doc', content: [{ type: 'audio', attrs: { mediaId: 'interview', title: 'Interview' } }] };
    const page = await created({ title: 'Interview', slug: 'interview', body });

    const refused = await post(page.id, 'publish');
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'missing_transcript' });
    expect(refused.json<{ message: string }>().message).toContain('interview');

    await context.app.db.media.update({ where: { id: 'interview' }, data: { transcript: 'Bonjour.' } });
    expect((await post(page.id, 'publish')).statusCode).toBe(200);
    // The public page gets what it needs to play it, and to say it.
    const shown = await call(context, null, { url: '/api/public/pages', query: { path: '/interview' } });
    expect(shown.json()).toMatchObject({
      files: { interview: { kind: 'AUDIO', fileName: 'interview.mp3', transcript: 'Bonjour.' } },
    });
  });

  it('take Markdown, store checked JSON and record the files they use', async () => {
    const page = await created({
      title: 'Infos pratiques',
      slug: 'infos-pratiques',
      body: '## Horaires\n\n![La cour](/api/media/with-alt/960)\n\n<b>gras</b>',
      shareImageId: 'without-alt',
    });

    expect(page.body.content).toEqual([
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Horaires' }] },
      { type: 'image', attrs: { mediaId: 'with-alt', caption: null, decorative: false } },
      { type: 'paragraph', content: [{ type: 'text', text: '<b>gras</b>' }] },
    ]);
    expect((await uses()).map(({ mediaId, contentKind }) => `${contentKind}:${mediaId}`)).toEqual([
      'PAGE:with-alt',
      'PAGE:without-alt',
    ]);

    await change(page.id, { body: 'Plus d’image', shareImageId: null });
    expect(await uses()).toEqual([]);
  });

  it.each([
    ['an address already used by a sister', { slug: 'adherer' }, 'slug'],
    ['a parent that does not exist', { parentId: 'nowhere' }, 'parentId'],
    ['a block outside the list', { body: { type: 'doc', content: [{ type: 'iframe' }] } }, 'document.content[0].type'],
    ['an image missing from the library', { body: image('gone') }, 'this file is not in the media library'],
    ['a document as share image', { shareImageId: 'programme' }, 'shareImageId'],
  ])('refuse %s, naming the field', async (_case, fields, field) => {
    await insertMedia(context, 'programme', { kind: 'DOCUMENT' });
    await created({ title: 'Adhérer', slug: 'adherer' });

    const response = await create({ title: 'Autre', slug: 'autre', ...fields });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toContain(field);
  });

  it('cannot become their own ancestor', async () => {
    const parent = await created({ title: 'Parent', slug: 'parent' });
    const child = await created({ title: 'Enfant', slug: 'enfant', parentId: parent.id });

    const response = await change(parent.id, { parentId: child.id });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_parent' });
    expect(response.json<{ message: string }>().message).toContain('parentId');
  });

  it('are deleted only without children, and free their files', async () => {
    const parent = await created({ title: 'Parent', slug: 'parent' });
    const child = await created({ title: 'Enfant', slug: 'enfant', parentId: parent.id, body: image('with-alt') });

    const refused = await call(context, editor, { method: 'DELETE', url: `${URL}/${parent.id}` });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'page_has_children' });

    expect((await call(context, editor, { method: 'DELETE', url: `${URL}/${child.id}` })).statusCode).toBe(204);
    expect(await uses()).toEqual([]);
    expect((await call(context, editor, { method: 'DELETE', url: '/api/media/with-alt' })).statusCode).toBe(204);
  });

  it('leave audit lines without their text', async () => {
    const page = await created({ title: 'Adhérer', slug: 'adherer', body: 'Un texte confidentiel' });
    await change(page.id, { lead: 'Un chapeau', body: 'Un autre texte' });
    await post(page.id, 'publish');

    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: 'PAGE' },
      orderBy: { createdAt: 'asc' },
    });
    expect(lines.map(({ summary }) => summary)).toEqual([
      'Page créée',
      'Page modifiée : chapeau, contenu',
      'Page publiée',
    ]);
    expect(JSON.stringify(lines)).not.toContain('texte');
  });

  it('are written by programs with content:write only, never by readers or the bureau', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    await insertAccount(context, 'reader', 'READER');
    await insertBureauMember(context, 'bureau');
    const admin = await signIn(context, 'admin@example.org');
    const { token: reading } = await createToken(context, admin, ['content:read']);
    const { token: writing } = await createToken(context, admin, ['content:write']);
    const payload = { title: 'Import', slug: 'import' };

    for (const cookie of [await signIn(context, 'reader@example.org'), await signIn(context, 'bureau@example.org')]) {
      expect((await call(context, cookie, { method: 'POST', url: URL, payload })).statusCode).toBe(403);
    }
    expect((await callWithToken(context, reading, { url: URL })).statusCode).toBe(200);
    expect((await callWithToken(context, reading, { method: 'POST', url: URL, payload })).statusCode).toBe(403);

    const imported = await callWithToken(context, writing, { method: 'POST', url: URL, payload });
    expect(imported.statusCode).toBe(201);
    // A token writes for its owner.
    expect(imported.json<Page>().createdBy).toMatchObject({ id: 'admin' });
  });
});
