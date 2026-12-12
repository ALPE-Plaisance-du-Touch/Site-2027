import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { currentFirstYear, membershipFirstYear } from '../reference/school-years.js';
import { call, insertMedia, startEmpty, type TestContext } from '../testing/callers.js';

const DAY = 86_400_000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);
const doc = (...content: object[]) => ({ type: 'doc', content });
const image = (mediaId: string, decorative = false) => ({ type: 'image', attrs: { mediaId, decorative } });
const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

const PUBLISHED = { state: 'PUBLISHED' as const, publishedAt: daysFromNow(-10) };
const SCHEDULED = { state: 'PUBLISHED' as const, publishedAt: daysFromNow(10) };

interface Listed {
  items: { slug: string }[];
  total: number;
  files: Record<string, { altText: string | null; fileName: string | null; versions: unknown[] }>;
}

/** Nothing here needs a session: every answer is what an anonymous visitor gets. */
describe('public reads', () => {
  let context: TestContext;
  const read = (url: string, query: Record<string, string> = {}) => call(context, null, { url, query });
  const json = async <Body>(url: string, query: Record<string, string> = {}) => {
    const response = await read(url, query);
    expect(response.statusCode, `${url} ${JSON.stringify(query)}`).toBe(200);
    return response.json<Body>();
  };

  beforeAll(async () => {
    context = await startEmpty();
    const { db } = context.app;
    await insertMedia(context, 'photo', { altText: 'Des stands dans un gymnase' });
    await insertMedia(context, 'cover', { altText: 'Une affiche' });
    await insertMedia(context, 'guide', { kind: 'DOCUMENT' });
    await db.media.update({ where: { id: 'photo' }, data: { fileName: 'camille-dupont.png' } });

    // Pages: a published branch, a draft, a scheduled page, and a published page under a draft.
    const page = (id: string, parentId: string | null, position: number, fields: object = PUBLISHED) =>
      db.page.create({ data: { id, title: id, slug: id, parentId, position, body: doc(paragraph(id)), ...fields } });
    await page('association', null, 1);
    await page('infos', 'association', 1, { ...PUBLISHED, body: doc(image('photo'), paragraph('Horaires')), lead: 'Pratique' });
    await page('brouillon', 'association', 2, { state: 'DRAFT' });
    await page('bientot', 'association', 3, SCHEDULED);
    await page('cache', null, 2, { state: 'DRAFT' });
    await page('orpheline', 'cache', 1);

    await db.contentAction.create({
      data: {
        id: 'bourse',
        name: 'Bourse aux vêtements',
        slug: 'bourse',
        summary: 'Deux fois par an',
        position: 1,
        imageId: 'cover',
        body: doc(paragraph('Les dépôts'), { type: 'document', attrs: { mediaId: 'guide' } }),
        keyFigures: [{ value: '1 200', label: 'articles vendus' }],
        contactEmails: ['bourse@example.org'],
        ...PUBLISHED,
      },
    });
    await db.contentAction.create({
      data: { id: 'forum', name: 'Forum', slug: 'forum', summary: 'Brouillon', position: 2, body: doc(), state: 'DRAFT' },
    });

    await db.school.create({
      data: { id: 'daudet', shortName: 'Daudet', fullName: 'École Alphonse Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance', photoId: 'photo', headName: 'Mme Martin' },
    });
    await db.school.create({
      data: { id: 'prevert', shortName: 'Prévert', fullName: 'École Jacques Prévert', slug: 'prevert', type: 'PRIMARY', town: 'Plaisance' },
    });
    await db.school.create({
      data: { id: 'ferme', shortName: 'Fermée', fullName: 'École fermée', slug: 'fermee', type: 'ELEMENTARY', town: 'Plaisance', active: false },
    });
    await db.school.create({
      data: { id: 'college', shortName: 'Collège', fullName: 'Collège Montesquieu', slug: 'college', type: 'MIDDLE', town: 'Plaisance' },
    });

    const news = (slug: string, days: number, fields: object, actions: string[] = [], schools: string[] = []) =>
      db.news.create({
        data: {
          id: slug,
          title: slug,
          slug,
          body: doc(paragraph(slug)),
          state: 'PUBLISHED',
          publishedAt: daysFromNow(days),
          actions: { connect: actions.map((id) => ({ id })) },
          schools: { connect: schools.map((id) => ({ id })) },
          ...fields,
        },
      });
    await news('rentree', -1, { coverImageId: 'cover' }, ['bourse', 'forum'], ['daudet', 'ferme']);
    await news('ancienne', -30, {}, ['bourse']);
    await news('forum-annonce', -2, {}, ['forum'], ['prevert']);
    await news('a-venir', 3, {}, ['bourse'], ['daudet']);
    await news('brouillon', -1, { state: 'DRAFT', publishedAt: null }, ['bourse'], ['daudet']);
    for (let index = 0; index < 4; index += 1) await news(`vieille-${index}`, -60 - index, {}, ['bourse']);

    await db.place.create({ data: { id: 'gymnase', name: 'Gymnase', postalAddress: '1 rue du Stade' } });
    const event = (slug: string, days: number, fields: object = {}) =>
      db.event.create({
        data: {
          id: slug,
          title: slug,
          slug,
          type: 'OTHER',
          startsAt: daysFromNow(days),
          body: doc(paragraph(slug)),
          ...PUBLISHED,
          ...fields,
        },
      });
    await event('bourse-printemps', 5, { actionId: 'bourse', placeId: 'gymnase', imageId: 'cover', statusNote: 'Créneaux complets' });
    await event('assemblee', 2, { type: 'GENERAL_MEETING', externalUrl: 'https://example.org/ag' });
    await event('reunion-bureau', 1, { type: 'MEETING', visibility: 'INTERNAL' });
    await event('bourse-automne', -40, { actionId: 'bourse' });
    await event('forum-metiers', -20, { actionId: 'forum' });
    await event('en-cours', -1, { endsAt: daysFromNow(1) });
    await event('pas-publie', 4, { state: 'DRAFT', publishedAt: null });
    await event('programme', 6, SCHEDULED);

    const year = await db.schoolYear.create({ data: { firstYear: currentFirstYear() } });
    await db.schoolYear.create({ data: { firstYear: currentFirstYear() - 1 } });
    const mandate = async (
      id: string,
      fields: { function: string; body: 'BUREAU' | 'BOARD'; position: number } & Record<string, unknown>,
      schoolYearId = year.id,
    ) => {
      await db.guardian.create({ data: { id, firstName: 'Prénom', lastName: id } });
      await db.mandate.create({
        data: { id, schoolYearId, guardianId: id, functionEmail: `${id}@alpe.example`, ...fields } as never,
      });
    };
    await mandate('presidente', { function: 'PRESIDENT', body: 'BUREAU', position: 1, displayConsentAt: new Date() });
    await mandate('tresorier', { function: 'TREASURER', body: 'BUREAU', position: 2 });
    await mandate('vp', { function: 'VICE_PRESIDENT_PRIMARY', body: 'BUREAU', position: 3, schoolId: 'daudet', displayConsentAt: new Date() });
    await mandate('membre', { function: 'BOARD_MEMBER', body: 'BOARD', position: 1, displayConsentAt: new Date() });
    await mandate('parti', { function: 'SECRETARY', body: 'BUREAU', position: 4, displayConsentAt: new Date(), endedAt: new Date() });
    const previous = await db.schoolYear.findUniqueOrThrow({ where: { firstYear: currentFirstYear() - 1 } });
    await mandate('ancien', { function: 'SECRETARY', body: 'BUREAU', position: 1, displayConsentAt: new Date() }, previous.id);
  });

  afterAll(async () => {
    await context.app.close();
  });

  describe('pages', () => {
    it('give the published tree, without a draft, a scheduled page or a page under a draft', async () => {
      const tree = await json<{ items: { title: string; path: string; depth: number }[] }>('/api/public/pages/tree');

      expect(tree.items).toEqual([
        { id: 'association', title: 'association', path: '/association', depth: 0 },
        { id: 'infos', title: 'infos', path: '/association/infos', depth: 1 },
      ]);
    });

    it('give a page by its path, with its breadcrumb, its children and its files', async () => {
      const page = await json<{
        path: string;
        lead: string;
        breadcrumb: object[];
        files: Listed['files'];
      }>('/api/public/pages', { path: '/association/infos' });

      expect(page).toMatchObject({ path: '/association/infos', lead: 'Pratique', breadcrumb: [{ title: 'association', path: '/association' }] });
      expect(page.files.photo).toMatchObject({ altText: 'Des stands dans un gymnase', fileName: null, versions: [] });

      const parent = await json<{ children: object[] }>('/api/public/pages', { path: '/association' });
      expect(parent.children).toEqual([{ title: 'infos', lead: 'Pratique', path: '/association/infos' }]);
    });

    it.each(['/association/brouillon', '/association/bientot', '/cache', '/cache/orpheline', '/inconnue', '/infos'])(
      'answer 404 for %s',
      async (path) => {
        expect((await read('/api/public/pages', { path })).statusCode).toBe(404);
      },
    );
  });

  describe('actions', () => {
    it('list the published actions only, with their images', async () => {
      const actions = await json<Listed>('/api/public/actions');

      expect(actions.items.map(({ slug }) => slug)).toEqual(['bourse']);
      expect(Object.keys(actions.files)).toEqual(['cover']);
    });

    it('give an action with its next public events and latest news, without its contact addresses', async () => {
      const response = await read('/api/public/actions/bourse');
      const action = response.json<{
        keyFigures: object[];
        nextEvents: { slug: string }[];
        latestNews: { slug: string }[];
        files: Listed['files'];
      }>();

      expect(response.statusCode).toBe(200);
      expect(action.keyFigures).toEqual([{ value: '1 200', label: 'articles vendus' }]);
      expect(action.nextEvents.map(({ slug }) => slug)).toEqual(['bourse-printemps']);
      expect(action.latestNews.map(({ slug }) => slug)).toEqual(['rentree', 'ancienne', 'vieille-0']);
      expect(action.files.guide).toMatchObject({ fileName: 'guide.pdf' });
      expect(response.body).not.toContain('bourse@example.org');
    });

    it('answer 404 for a draft action', async () => {
      expect((await read('/api/public/actions/forum')).statusCode).toBe(404);
    });
  });

  describe('news', () => {
    it('list the published news, latest first, with pages', async () => {
      const first = await json<Listed>('/api/public/news', { pageSize: '2' });
      const second = await json<Listed>('/api/public/news', { pageSize: '2', page: '2' });

      expect(first.total).toBe(7);
      expect(first.items.map(({ slug }) => slug)).toEqual(['rentree', 'forum-annonce']);
      expect(second.items.map(({ slug }) => slug)).toEqual(['ancienne', 'vieille-0']);
      expect(first.files.cover).toBeDefined();
    });

    it('show only the published categories and the active schools of a news item', async () => {
      const news = await json<{ actions: object[]; schools: object[] }>('/api/public/news/rentree');

      expect(news.actions).toEqual([{ name: 'Bourse aux vêtements', slug: 'bourse' }]);
      expect(news.schools).toEqual([{ shortName: 'Daudet', slug: 'daudet' }]);
    });

    it('filter by action and by school', async () => {
      const byAction = await json<Listed>('/api/public/news', { action: 'bourse' });
      const bySchool = await json<Listed>('/api/public/news', { school: 'daudet' });
      const byDraftAction = await json<Listed>('/api/public/news', { action: 'forum' });

      expect(byAction.total).toBe(6);
      expect(bySchool.items.map(({ slug }) => slug)).toEqual(['rentree']);
      expect(byDraftAction.items).toEqual([]);
    });

    it.each(['a-venir', 'brouillon', 'inconnue'])('answer 404 for %s', async (slug) => {
      expect((await read(`/api/public/news/${slug}`)).statusCode).toBe(404);
    });
  });

  describe('events', () => {
    it('list the public upcoming events, soonest first, an event under way included', async () => {
      const events = await json<{ items: { slug: string; place: object | null; action: object | null }[] }>(
        '/api/public/events',
      );

      expect(events.items.map(({ slug }) => slug)).toEqual(['en-cours', 'assemblee', 'bourse-printemps']);
      expect(events.items[2]).toMatchObject({
        place: { name: 'Gymnase', postalAddress: '1 rue du Stade' },
        action: { name: 'Bourse aux vêtements', slug: 'bourse' },
        statusNote: 'Créneaux complets',
      });
    });

    it('list the past ones, latest first, without the category of a draft action', async () => {
      const events = await json<{ items: { slug: string; action: object | null }[] }>('/api/public/events', {
        when: 'past',
      });

      expect(events.items.map(({ slug }) => slug)).toEqual(['forum-metiers', 'bourse-automne']);
      expect(events.items[0]?.action).toBeNull();
    });

    it('filter by action', async () => {
      const events = await json<Listed>('/api/public/events', { when: 'past', action: 'bourse' });

      expect(events.items.map(({ slug }) => slug)).toEqual(['bourse-automne']);
    });

    it('give a public event with its description and link', async () => {
      const event = await json<{ externalUrl: string; body: object }>('/api/public/events/assemblee');

      expect(event.externalUrl).toBe('https://example.org/ag');
      expect(event.body).toEqual(doc(paragraph('assemblee')));
    });

    it.each(['reunion-bureau', 'pas-publie', 'programme'])('answer 404 for %s', async (slug) => {
      expect((await read(`/api/public/events/${slug}`)).statusCode).toBe(404);
    });
  });

  describe('iCalendar', () => {
    const uids = (text: string) => [...text.matchAll(/^UID:(.+)@/gm)].map(([, id]) => id);

    it('gives the public events not over yet, soonest first, as a feed', async () => {
      const response = await read('/api/public/agenda.ics');

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('text/calendar; charset=utf-8');
      expect(response.headers['content-disposition']).toBeUndefined();
      expect(response.body.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
      // Neither internal, nor draft, nor scheduled, nor over.
      expect(uids(response.body)).toEqual(['en-cours', 'assemblee', 'bourse-printemps']);
      expect(response.body).toContain('LOCATION:Gymnase\\, 1 rue du Stade');
    });

    it('gives one public event to add, past ones included', async () => {
      const response = await read('/api/public/events/bourse-automne/ics');

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-disposition']).toBe('attachment; filename="bourse-automne.ics"');
      expect(uids(response.body)).toEqual(['bourse-automne']);
    });

    it.each(['reunion-bureau', 'pas-publie', 'programme', 'inconnu'])('answers 404 for %s', async (slug) => {
      expect((await read(`/api/public/events/${slug}/ics`)).statusCode).toBe(404);
    });
  });

  describe('schools', () => {
    it('list the active schools, a primary school with the elementary ones', async () => {
      const all = await json<Listed>('/api/public/schools');
      const elementary = await json<Listed>('/api/public/schools', { type: 'ELEMENTARY' });

      expect(all.items.map(({ slug }) => slug)).toEqual(['daudet', 'prevert', 'college']);
      expect(elementary.items.map(({ slug }) => slug)).toEqual(['daudet', 'prevert']);
      expect(Object.keys(all.files)).toEqual(['photo']);
    });

    it('give a school with its details and latest news, and no representative', async () => {
      const response = await read('/api/public/schools/daudet');
      const school = response.json<{ headName: string; latestNews: { slug: string }[] }>();

      expect(school.headName).toBe('Mme Martin');
      expect(school.latestNews.map(({ slug }) => slug)).toEqual(['rentree']);
      expect(response.body).not.toContain('vp');
    });

    it('answer 404 for an inactive school', async () => {
      expect((await read('/api/public/schools/fermee')).statusCode).toBe(404);
    });
  });

  describe('team', () => {
    it('gives the mandates in force this year, a name only with consent', async () => {
      const team = await json<{
        schoolYear: string;
        bureau: { id: string; name: string | null; functionEmail: string; school: object | null }[];
        board: { id: string }[];
      }>('/api/public/team');

      expect(team.bureau.map(({ id }) => id)).toEqual(['presidente', 'tresorier', 'vp']);
      expect(team.bureau[0]?.name).toBe('Prénom presidente');
      expect(team.bureau[1]).toMatchObject({ name: null, functionEmail: 'tresorier@alpe.example' });
      expect(team.bureau[2]?.school).toEqual({ shortName: 'Daudet', slug: 'daudet' });
      expect(team.board.map(({ id }) => id)).toEqual(['membre']);
      expect(JSON.stringify(team)).not.toMatch(/Prénom (tresorier|parti|ancien)/);
    });
  });

  describe('membership', () => {
    it('switches to the next year on 1 July, in Paris', () => {
      // 30 June 2027 at 23:30 and 1 July at 00:30, summer time.
      expect(membershipFirstYear(new Date('2027-06-30T21:30:00Z'))).toBe(2026);
      expect(membershipFirstYear(new Date('2027-06-30T22:30:00Z'))).toBe(2027);
      expect(membershipFirstYear(new Date('2027-09-01T12:00:00Z'))).toBe(2027);
      expect(membershipFirstYear(new Date('2028-01-15T12:00:00Z'))).toBe(2027);
    });

    it('gives the year joined today, its fee and its form', async () => {
      const firstYear = membershipFirstYear();
      await context.app.db.schoolYear.upsert({
        where: { firstYear },
        create: { firstYear, feeCents: 1500, helloAssoFormSlug: 'adhesion' },
        update: { feeCents: 1500, helloAssoFormSlug: 'adhesion' },
      });

      expect(await json('/api/public/membership')).toEqual({
        schoolYear: `${firstYear}-${firstYear + 1}`,
        firstYear,
        feeCents: 1500,
        helloAssoFormSlug: 'adhesion',
      });
    });
  });

  describe('sitemap', () => {
    it('lists what the public sees at an address of its own, with its last change', async () => {
      const { entries } = await json<{ entries: { path: string; updatedAt: string }[] }>('/api/public/sitemap');
      const paths = entries.map(({ path }) => path);

      expect(paths).toEqual(
        expect.arrayContaining([
          '/association',
          '/association/infos',
          '/actions/bourse',
          '/etablissements/daudet',
          '/actualites/rentree',
          '/agenda/assemblee',
          '/agenda/bourse-automne',
        ]),
      );
      // Drafts, scheduled contents, a page under a draft, an inactive school, an internal event.
      for (const hidden of [
        '/association/brouillon',
        '/association/bientot',
        '/cache/orpheline',
        '/actions/forum',
        '/etablissements/fermee',
        '/actualites/a-venir',
        '/actualites/brouillon',
        '/agenda/reunion-bureau',
        '/agenda/programme',
      ]) {
        expect(paths).not.toContain(hidden);
      }
      expect(entries.every(({ updatedAt }) => !Number.isNaN(Date.parse(updatedAt)))).toBe(true);
    });
  });

  it('opens no write route', async () => {
    for (const url of ['/api/public/news', '/api/public/pages/tree', '/api/public/team']) {
      expect((await call(context, null, { method: 'POST', url, payload: {} })).statusCode).toBe(404);
    }
  });
});
