import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertAccount, insertMedia, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/news';

interface News {
  id: string;
  title: string;
  slug: string;
  status: string;
  lead: string | null;
  coverImageId: string | null;
  actions: { id: string; name: string; slug: string }[];
  schools: { id: string; shortName: string; slug: string }[];
}

interface NewsList {
  items: News[];
  total: number;
  counts: Record<'ALL' | 'DRAFT' | 'SCHEDULED' | 'PUBLISHED', number>;
}

describe('news', () => {
  let context: TestContext;
  let editor: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
    await insertMedia(context, 'cover', { altText: 'Des stands dans un gymnase' });
    await insertMedia(context, 'poster');
    const { db } = context.app;
    for (const [id, position] of [['bourse', 1], ['forum', 2]] as const) {
      await db.contentAction.create({ data: { id, name: id, slug: id, summary: id, position, body: {} } });
    }
    for (const id of ['daudet', 'prevert']) {
      await db.school.create({
        data: { id, shortName: id, fullName: id, slug: id, type: 'ELEMENTARY', town: 'Plaisance du Touch' },
      });
    }
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, editor, { method: 'POST', url: URL, payload });
  const created = async (payload: object) => {
    const response = await create(payload);
    expect(response.statusCode).toBe(201);
    return response.json<News>();
  };
  const post = (id: string, verb: string, payload?: object) =>
    call(context, editor, { method: 'POST', url: `${URL}/${id}/${verb}`, ...(payload && { payload }) });
  const list = async (query: Record<string, string> = {}) =>
    (await call(context, editor, { url: URL, query })).json<NewsList>();

  it('are classed by action and by school, and published', async () => {
    const news = await created({
      title: 'La bourse d’automne',
      slug: 'bourse-automne',
      lead: 'Retour sur une belle édition.',
      coverImageId: 'cover',
      actionIds: ['forum', 'bourse', 'bourse'],
      schoolIds: ['prevert', 'daudet'],
      body: '## Merci\n\nÀ tous les bénévoles.',
    });

    expect(news).toMatchObject({ status: 'DRAFT', lead: 'Retour sur une belle édition.' });
    expect(news.actions.map(({ id }) => id)).toEqual(['bourse', 'forum']);
    expect(news.schools.map(({ id }) => id)).toEqual(['daudet', 'prevert']);

    expect((await post(news.id, 'publish')).json<News>().status).toBe('PUBLISHED');
    const { items } = await list({ status: 'PUBLISHED' });
    expect(items).toMatchObject([{ id: news.id, actions: [{ name: 'bourse' }, { name: 'forum' }] }]);
    expect(await context.app.db.mediaUse.count({ where: { contentKind: 'NEWS', mediaId: 'cover' } })).toBe(1);

    const changed = await call(context, editor, {
      method: 'PATCH',
      url: `${URL}/${news.id}`,
      payload: { actionIds: ['forum'], schoolIds: [] },
    });
    expect(changed.json<News>()).toMatchObject({ actions: [{ id: 'forum' }], schools: [] });
  });

  it('are filtered by status, action and title, with the counts by status', async () => {
    const autumn = await created({ title: 'Bourse d’automne', slug: 'bourse-automne', actionIds: ['bourse'] });
    const spring = await created({ title: 'Bourse de printemps', slug: 'bourse-printemps', actionIds: ['bourse'] });
    const forum = await created({ title: 'Le forum 2027', slug: 'forum-2027', actionIds: ['forum'] });
    await post(autumn.id, 'publish', { publishedAt: '2026-10-05T08:00:00Z' });
    await post(forum.id, 'publish');
    const later = new Date(Date.now() + 7 * 86_400_000).toISOString();
    await post(spring.id, 'publish', { publishedAt: later });

    const all = await list();
    expect(all.counts).toEqual({ ALL: 3, DRAFT: 0, SCHEDULED: 1, PUBLISHED: 2 });
    // The latest first.
    expect(all.items.map(({ slug }) => slug)).toEqual(['bourse-printemps', 'forum-2027', 'bourse-automne']);

    const bourse = await list({ action: 'bourse', status: 'PUBLISHED' });
    expect(bourse.items.map(({ id }) => id)).toEqual([autumn.id]);
    expect(bourse.total).toBe(1);
    expect(bourse.counts).toEqual({ ALL: 2, DRAFT: 0, SCHEDULED: 1, PUBLISHED: 1 });

    const searched = await list({ search: 'PRINTEMPS' });
    expect(searched.items.map(({ id }) => id)).toEqual([spring.id]);

    const paged = await list({ page: '2', pageSize: '2' });
    expect(paged).toMatchObject({ total: 3, items: [{ id: autumn.id }] });
  });

  it('cannot be published with a cover image lacking alt text', async () => {
    const news = await created({ title: 'Le forum', slug: 'forum', coverImageId: 'poster' });

    const refused = await post(news.id, 'publish');
    expect(refused.statusCode).toBe(409);
    expect(refused.json<{ message: string }>().message).toContain('poster');
  });

  it.each([
    ['an unknown action', { actionIds: ['nowhere'] }, 'actionIds'],
    ['an unknown school', { schoolIds: ['nowhere'] }, 'schoolIds'],
    ['a cover image missing from the library', { coverImageId: 'gone' }, 'coverImageId'],
  ])('refuse %s, naming the field', async (_case, fields, field) => {
    const response = await create({ title: 'Une actualité', slug: 'une-actualite', ...fields });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toContain(field);
  });

  it('have their own address, and leave audit lines', async () => {
    const news = await created({ title: 'Une actualité', slug: 'une-actualite' });
    const taken = await create({ title: 'Une autre', slug: 'une-actualite' });
    expect(taken.json()).toMatchObject({ error: 'slug_taken' });

    const deleted = await call(context, editor, { method: 'DELETE', url: `${URL}/${news.id}` });
    expect(deleted.statusCode).toBe(204);
    const lines = await context.app.db.auditLog.findMany({ where: { objectType: 'NEWS' }, orderBy: { createdAt: 'asc' } });
    expect(lines.map(({ summary }) => summary)).toEqual(['Actualité créée', 'Actualité supprimée']);
  });
});
