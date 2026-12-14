import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { importRows, Journal } from './journal.ts';
import { Report } from './report.ts';
import { Site, SiteUnavailable } from './site.ts';
import { startFakeSite, TOKEN, type FakeSite } from './testing/fake-site.ts';

interface Row {
  id: number;
  slug: string;
}

const ROWS: Row[] = Array.from({ length: 300 }, (_, index) => ({ id: index + 1, slug: `row-${index + 1}` }));

describe('a run that resumes', () => {
  let fake: FakeSite;
  let folder: string;
  let file: string;
  let site: Site;

  before(async () => {
    fake = await startFakeSite({ limitEvery: 11, retryAfter: '0' });
    site = new Site({ url: fake.url, token: TOKEN });
  });
  after(() => fake.close());
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'reprises-journal-'));
    file = join(folder, 'source.json');
    fake.created.clear();
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  function run(rows: Iterable<Row>, report = new Report()) {
    return importRows({
      kind: 'things',
      rows,
      sourceId: (row) => row.id,
      journal: new Journal(file),
      report,
      write: async (row) => {
        const { id } = await site.post<{ id: string }>('/api/things', { slug: row.slug });
        return { outcome: 'created', siteId: id };
      },
    });
  }

  test('goes on where it stopped, and a run with nothing left writes nothing', async () => {
    function* stoppingAt(limit: number) {
      for (const row of ROWS) {
        if (row.id > limit) throw new SiteUnavailable('the site went away');
        yield row;
      }
    }
    await assert.rejects(run(stoppingAt(150)), SiteUnavailable);
    assert.equal(fake.created.size, 150);
    assert.equal(new Journal(file).size('things'), 150);

    const second = new Report();
    await run(ROWS, second);
    assert.deepEqual([...fake.created.keys()], ROWS.map((row) => row.slug));
    assert.deepEqual(second.counts('things'), { read: 300, created: 150, updated: 0, skipped: 150, refused: 0 });

    const requestsBefore = fake.requests.length;
    const third = new Report();
    await run(ROWS, third);
    assert.equal(fake.requests.length, requestsBefore);
    assert.deepEqual(third.counts('things'), { read: 300, created: 0, updated: 0, skipped: 300, refused: 0 });
  });

  test('reports a refused row with its source id and code, and goes on', async () => {
    const rows = [
      { id: 1, slug: 'first' },
      { id: 2, slug: 'first' },
      { id: 3, slug: '' },
      { id: 4, slug: 'fourth' },
    ];
    const report = new Report();
    await run(rows, report);

    assert.deepEqual(report.counts('things'), { read: 4, created: 2, updated: 0, skipped: 0, refused: 2 });
    assert.deepEqual(report.listed('things'), [
      { sourceId: '2', reason: '409 slug_taken' },
      { sourceId: '3', reason: '400 invalid_body' },
    ]);
    // A refused row is not journaled: the next run tries it again.
    assert.equal(new Journal(file).get('things', 2), undefined);
  });

  test('keeps the previous journal readable', () => {
    const journal = new Journal(file);
    journal.set('things', 7, 'site-7');
    journal.set('others', 'a-slug', 'site-8');
    const reread = new Journal(file);
    assert.equal(reread.get('things', 7), 'site-7');
    assert.equal(reread.get('others', 'a-slug'), 'site-8');
    assert.throws(() => journal.set('things', 'jean@example.org', 'site-9'), /looks like/);
  });
});
