import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { retryAfter, Site, SiteRefusal, SiteUnavailable } from './site.ts';
import { startFakeSite, TOKEN, VERSION, type FakeSite } from './testing/fake-site.ts';

function siteOn(fake: FakeSite, waits: number[] = [], token = TOKEN): Site {
  return new Site({
    url: fake.url,
    token,
    sleep: async (milliseconds) => {
      waits.push(milliseconds);
    },
  });
}

describe('writing to the site', () => {
  let fake: FakeSite;
  before(async () => {
    fake = await startFakeSite({ limitEvery: 7, retryAfter: '2' });
  });
  after(() => fake.close());

  test('writes every row once, in order, waiting what each 429 asks', async () => {
    const waits: number[] = [];
    const site = siteOn(fake, waits);
    const slugs = Array.from({ length: 300 }, (_, index) => `row-${index + 1}`);

    for (const slug of slugs) await site.post('/api/things', { slug });

    assert.deepEqual([...fake.created.keys()], slugs);
    assert.ok(waits.length >= 40, `expected about 50 waits, got ${waits.length}`);
    assert.ok(waits.every((milliseconds) => milliseconds === 2000));
    assert.equal((await site.listAll<{ slug: string }>('/api/things')).length, 300);
  });

  test('turns a refusal into its status and code, never its message', async () => {
    const site = siteOn(fake);
    await site.post('/api/things', { slug: 'taken' });

    await assert.rejects(site.post('/api/things', { slug: 'taken' }), (error) => {
      assert.ok(error instanceof SiteRefusal);
      assert.equal(error.status, 409);
      assert.equal(error.code, 'slug_taken');
      assert.equal(error.message, 'POST /api/things: 409 slug_taken');
      return true;
    });
    await assert.rejects(site.post('/api/things', {}), { status: 400, code: 'invalid_body' });
  });

  test('stops on a refused token, without printing it', async () => {
    const site = siteOn(fake, [], 'alpe_another-invented-token-refused');
    await assert.rejects(site.get('/api/health'), (error) => {
      assert.ok(error instanceof SiteUnavailable);
      assert.doesNotMatch(error.message, /alpe_/);
      return true;
    });
  });

  test('shows the path of a failed call without its query', async () => {
    const site = siteOn(fake);
    await assert.rejects(site.get('/api/unknown?search=Dupont'), (error) => {
      assert.ok(error instanceof SiteRefusal);
      assert.equal(error.message, 'GET /api/unknown: 404 not_found');
      return true;
    });
  });

  test('hides a segment that may hold a phone or an address, and shows an identifier', async () => {
    const site = siteOn(fake);
    const id = 'a1b2c301-2345-4678-9abc-ef1234567890';
    for (const [path, shown] of [
      ['/api/gaps/33612345678%40c.us/notification', '/api/gaps/…/notification'],
      ['/api/gaps/33612345678', '/api/gaps/…'],
      [`/api/gaps/${id}/notification`, `/api/gaps/${id}/notification`],
    ]) {
      await assert.rejects(site.get(path!), { message: `GET ${shown}: 404 not_found` });
    }
  });
});

describe('checking the target before writing', () => {
  test('goes on when the site answers the version asked for', async () => {
    const fake = await startFakeSite();
    try {
      await siteOn(fake).checkTarget(VERSION);
    } finally {
      await fake.close();
    }
  });

  test('stops when the site runs another version', async () => {
    const fake = await startFakeSite({ version: '0.4.0' });
    try {
      await assert.rejects(siteOn(fake).checkTarget(VERSION), SiteUnavailable);
      assert.equal(fake.created.size, 0);
    } finally {
      await fake.close();
    }
  });

  test('stops when the address sends elsewhere, without following', async () => {
    const elsewhere = await startFakeSite();
    const fake = await startFakeSite({
      handle: (_request, response) => {
        response.writeHead(301, { location: `${elsewhere.url}/api/health` }).end();
        return true;
      },
    });
    try {
      await assert.rejects(siteOn(fake).checkTarget(VERSION), /redirected elsewhere/);
      assert.deepEqual(elsewhere.requests, []);
    } finally {
      await fake.close();
      await elsewhere.close();
    }
  });

  test('stops when nothing answers', async () => {
    const fake = await startFakeSite();
    await fake.close();
    const site = new Site({ url: fake.url, token: TOKEN, sleep: async () => {}, maxAttempts: 3 });
    await assert.rejects(site.checkTarget(VERSION), SiteUnavailable);
  });
});

describe('retrying', () => {
  test('sends a read again after a network failure', async () => {
    let dropped = false;
    const fake = await startFakeSite({
      handle: (request) => {
        if (dropped) return false;
        dropped = true;
        request.socket.destroy();
        return true;
      },
    });
    try {
      assert.deepEqual(await siteOn(fake).get('/api/health'), { status: 'ok', version: VERSION, commit: null });
    } finally {
      await fake.close();
    }
  });

  test('never sends a write again once it may have reached the site', async () => {
    const fake = await startFakeSite({
      handle: (request) => {
        request.socket.destroy();
        return true;
      },
    });
    try {
      await assert.rejects(siteOn(fake).post('/api/things', { slug: 'once' }), SiteUnavailable);
      assert.equal(fake.requests.length, 1);
    } finally {
      await fake.close();
    }
  });

  test('reads Retry-After in seconds or as a date, within bounds', () => {
    const now = Date.parse('2026-12-14T10:00:00Z');
    assert.equal(retryAfter('3', now), 3000);
    assert.equal(retryAfter('Mon, 14 Dec 2026 10:00:10 GMT', now), 10_000);
    assert.equal(retryAfter('3600', now), 120_000);
    assert.equal(retryAfter('-5', now), 0);
    assert.equal(retryAfter(null, now), 5000);
    assert.equal(retryAfter('soon', now), 5000);
  });
});
