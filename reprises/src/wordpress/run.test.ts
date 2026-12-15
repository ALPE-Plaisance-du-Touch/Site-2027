import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Journal } from '../journal.ts';
import { Report } from '../report.ts';
import { recordingSite, type RecordingSite } from '../testing/recording-site.ts';
import { wordPress } from './fixtures/wordpress.ts';
import { importWordPress } from './run.ts';

async function run(site: RecordingSite, journal = new Journal(null), source = wordPress()) {
  const report = new Report();
  const downloads: string[] = [];
  await importWordPress({
    source,
    site,
    journal,
    report,
    download: async (url) => {
      downloads.push(url.split('/').pop()!);
      return new Uint8Array([1]);
    },
  });
  return { report, journal, downloads };
}

const find = async (site: RecordingSite, path: string, slug: string) => (await site.rows(path)).find((row) => row.slug === slug);

describe('the whole migration', () => {
  test('a news item keeps its address, its date, its action and its schools', async () => {
    const site = recordingSite();
    await run(site);
    const news = await find(site, '/api/news', 'programme');
    assert.equal(news?.title, 'C’est la fête');
    assert.equal(news?.lead, 'Tout le programme.');
    assert.equal(news?.state, 'PUBLISHED');
    assert.deepEqual(news?.actionIds, [(await find(site, '/api/actions', 'bourse-aux-vetements'))?.id]);
    assert.deepEqual(news?.schoolIds, [(await find(site, '/api/schools', 'la-riviere'))?.id]);
    assert.deepEqual(site.writes.find(({ call }) => call === `POST /api/news/${String(news?.id)}/publish`)?.body, { publishedAt: '2024-05-03T08:15:00.000Z' });
  });

  test('a news item that shows an image without text stays a draft, and its address leads to the list for now', async () => {
    const site = recordingSite();
    const { report } = await run(site);
    assert.equal((await find(site, '/api/news', 'fete'))?.state, 'DRAFT');
    assert.ok(report.listed('news').some(({ sourceId, reason }) => sourceId === '10' && reason.startsWith('draft:')));
    assert.ok(report.listed('files').some(({ sourceId, reason }) => sourceId === '30' && reason === 'image without alternative text'));
    const redirects = await site.rows('/api/redirects');
    const to = (source: string) => redirects.filter((row) => row.source === source).map(({ target, permanent }) => ({ target, permanent }));
    assert.deepEqual(to('/2024/05/03/fete'), [{ target: '/actualites', permanent: false }]);
    assert.deepEqual(to('/2024/05/03/programme'), [{ target: '/actualites/programme', permanent: true }]);
  });

  test('a news item without a title is named after its date, and stays a draft', async () => {
    const site = recordingSite();
    const source = wordPress();
    source.posts[1]!.title.rendered = '';
    const { report } = await run(site, new Journal(null), source);
    const news = await find(site, '/api/news', 'programme');
    assert.equal(news?.title, 'Actualité du 3 mai 2024');
    assert.equal(news?.state, 'DRAFT');
    assert.ok(report.listed('news').some(({ sourceId, reason }) => sourceId === '11' && reason.startsWith('draft: no title')));
  });

  test('copies only the files in use, once, with their texts, and names those refused', async () => {
    const site = recordingSite();
    const { report, downloads } = await run(site);
    assert.deepEqual(downloads.sort(), ['cour.jpg', 'stand.png', 'tract.pdf']);
    const texts = site.writes.filter(({ call }) => call.startsWith('PATCH /api/media/')).map(({ body }) => body);
    assert.deepEqual(texts, [{ altText: 'Un stand de jeux', caption: 'Le stand en mai' }]);
    assert.ok(report.listed('files').some(({ sourceId, reason }) => sourceId === '33' && reason.includes('is not accepted, used by news 11')));
  });

  test('rewrites the links of a body', async () => {
    const site = recordingSite();
    const { report } = await run(site);
    const body = JSON.stringify((await find(site, '/api/news', 'programme'))?.body);
    assert.match(body, /"href":"\/actions\/bourse-aux-vetements"/);
    assert.match(body, /"href":"https:\/\/exemple\.org\/page"/);
    assert.match(body, /"href":"\/contact"/);
    assert.match(body, /"type":"document"/);
    assert.doesNotMatch(body, /alpe-plaisance\.org|http:/);
    const reasons = report.listed('news').filter(({ sourceId }) => sourceId === '11').map(({ reason }) => reason);
    assert.ok(reasons.includes('http link, now https: to check'));
    assert.ok(reasons.includes('link to an unknown former page, its text kept'));
    assert.ok(reasons.includes('link to a file not copied, its text kept'));
  });

  test('two schools become one, the first one winning', async () => {
    const site = recordingSite();
    await run(site);
    const school = await find(site, '/api/schools', 'la-riviere');
    assert.equal(school?.headName, 'Dominique Exemple');
    assert.equal(school?.phone, '05 00 00 00 00');
    assert.equal(school?.type, 'PRIMARY');
  });

  test('the page of the heads of lists is a draft, and a page of no table is named', async () => {
    const site = recordingSite();
    const { report } = await run(site);
    assert.equal((await find(site, '/api/pages', 'infos-tetes-de-liste'))?.state, 'DRAFT');
    assert.equal((await find(site, '/api/pages', 'association'))?.state, 'PUBLISHED');
    assert.ok(report.listed('pages').some(({ sourceId }) => sourceId === '6'));
  });

  test('covers every address of the sitemaps, files and their resized copies, and names the one it cannot place', async () => {
    const site = recordingSite();
    const { report } = await run(site);
    const redirects = new Map((await site.rows('/api/redirects')).map(({ source, target }) => [source, target]));
    assert.equal(redirects.get('/lassociation'), '/association');
    assert.equal(redirects.get('/event/bourse-de-printemps'), '/agenda/bourse-de-printemps');
    assert.equal(redirects.get('/event/cache'), '/agenda?quand=passes');
    assert.equal(redirects.get('/events/categorie/association/nocturne-des-metiers'), '/agenda?action=forum-des-metiers');
    assert.equal(redirects.get('/elu-etablissement/une-liste'), '/etablissements');
    assert.equal(redirects.get('/category/actions/bourse-aux-vetements'), '/actualites?action=bourse-aux-vetements');
    assert.equal(redirects.get('/wp-content/uploads/2024/05/cour.jpg'), redirects.get('/wp-content/uploads/2024/05/cour-300x200.jpg'));
    assert.equal(redirects.has('/adhesion'), false);
    assert.deepEqual(report.listed('redirects').map(({ sourceId }) => sourceId), ['/inconnue']);
    // No target is a source: the site would refuse the batch.
    for (const target of redirects.values()) assert.equal(redirects.has(String(target).split(/[?#]/)[0]), false);
  });

  test('a second run changes nothing', async () => {
    const site = recordingSite();
    const { journal } = await run(site);
    site.writes.length = 0;
    const { report, downloads } = await run(site, journal);
    assert.deepEqual(site.writes, []);
    assert.deepEqual(downloads, []);
    for (const kind of ['schools', 'places', 'actions', 'pages', 'news', 'events', 'redirects']) {
      const { read, skipped } = report.counts(kind);
      assert.equal(skipped, read, kind);
    }
  });

  test('once the draft is published, a later run makes its redirect permanent', async () => {
    const site = recordingSite();
    const { journal } = await run(site);
    await site.post(`/api/news/${String((await find(site, '/api/news', 'fete'))?.id)}/publish`, {});
    site.writes.length = 0;
    await run(site, journal);
    assert.deepEqual(site.writes.map(({ body }) => body), [{ target: '/actualites/fete', permanent: true }]);
  });

  test('updates what the site already holds under the same address', async () => {
    const site = recordingSite();
    const { id } = await site.post<{ id: string }>('/api/actions', { slug: 'bourse-aux-vetements', name: 'Démo', summary: 'Démo' });
    await site.post('/api/places', { slug: '', name: 'SALLE D’ETE', postalAddress: 'Ailleurs' });
    await run(site);
    const actions = (await site.rows('/api/actions')).filter(({ slug }) => slug === 'bourse-aux-vetements');
    assert.deepEqual(actions.map((row) => [row.id, row.name, row.state]), [[id, 'Démo', 'PUBLISHED']]);
    assert.deepEqual((await site.rows('/api/places')).map(({ postalAddress }) => postalAddress), ['2 place Inventée, 31830 Plaisance du Touch']);
  });

  test('stops with the journal of another database', async () => {
    const { journal } = await run(recordingSite());
    const other = recordingSite();
    await assert.rejects(run(other, journal), /another database/);
    assert.deepEqual(other.writes, []);
  });
});
