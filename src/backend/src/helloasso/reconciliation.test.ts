import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FastifyBaseLogger } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDueJobs } from '../jobs/jobs.js';
import { membershipFirstYear } from '../reference/school-years.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';
import { testConfig } from '../testing/test-app.js';
import { reconciliationJob } from './reconciliation.js';

const SLUG = 'adhesion-2026-2027';
const ORGANIZATION = 'alpe-plaisance-du-touch';
const CLIENT = { id: 'client-essai', secret: 'secret-essai-a-ne-pas-montrer' };

type Order = { id: number; date: string; formSlug: string; payer: { email: string }; items: Record<string, unknown>[] };

const newFamilyOrder = (): Order =>
  (JSON.parse(readFileSync(new URL('./fixtures/order-new-family.json', import.meta.url), 'utf8')) as { data: Order }).data;

/** An order of a family already recorded, refunded since. */
const refundedOrder: Order = {
  id: 90003,
  date: '2026-09-07T09:00:00+02:00',
  formSlug: SLUG,
  payer: { email: 'jo.rembourse@example.org' },
  items: [{ id: 70010, type: 'Membership', name: 'Adhésion famille', state: 'Refunded', amount: 1500, user: { firstName: 'Jo', lastName: 'Rembourse' } }],
};

/** HelloAsso as the reconciliation sees it: a token, then the orders, a page at a time. */
function fakeHelloAsso(answer: { status?: number } = {}) {
  const calls: string[] = [];
  const server = createServer((request, response) => {
    calls.push(`${request.method} ${request.url}`);
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on('end', () => {
      const send = (status: number, json: unknown) => {
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(JSON.stringify(json));
      };
      if (answer.status) return send(answer.status, { error: `body naming ${CLIENT.secret}` });
      if (request.url === '/oauth2/token') {
        const form = new URLSearchParams(body);
        const isRight = form.get('client_id') === CLIENT.id && form.get('client_secret') === CLIENT.secret;
        return isRight ? send(200, { access_token: 'jeton', expires_in: 1800 }) : send(401, {});
      }
      if (request.headers.authorization !== 'Bearer jeton') return send(401, {});
      const url = new URL(request.url ?? '', 'http://fake');
      if (url.pathname !== `/v5/organizations/${ORGANIZATION}/forms/Membership/${SLUG}/orders`) return send(404, {});
      const page = url.searchParams.get('continuationToken');
      if (!page) return send(200, { data: [newFamilyOrder()], pagination: { continuationToken: 'page-2' } });
      if (page === 'page-2') return send(200, { data: [refundedOrder], pagination: { continuationToken: 'page-3' } });
      return send(200, { data: [], pagination: { continuationToken: 'page-3' } });
    });
  });
  return { server, calls };
}

const listen = (server: Server) =>
  new Promise<string>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
  });

const silentLog = () => {
  const lines: unknown[] = [];
  const keep = (entry: unknown) => {
    lines.push(entry);
  };
  return { lines, log: { info: keep, error: keep, warn: keep } as unknown as FastifyBaseLogger };
};

describe('the weekly HelloAsso reconciliation', () => {
  let context: TestContext;
  let fake: ReturnType<typeof fakeHelloAsso>;

  async function start(answer: { status?: number } = {}) {
    fake = fakeHelloAsso(answer);
    const url = await listen(fake.server);
    const config = testConfig({ HELLOASSO_CLIENT_ID: CLIENT.id, HELLOASSO_CLIENT_SECRET: CLIENT.secret, HELLOASSO_API_URL: url });
    const services = { db: context.app.db, mailer: context.mailer, log: context.app.log, siteUrl: config.PUBLIC_SITE_URL };
    return reconciliationJob(services, config);
  }

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    const year = await db.schoolYear.create({ data: { firstYear: membershipFirstYear(), feeCents: 1500, helloAssoFormSlug: SLUG } });
    await db.settings.upsert({ where: { id: 1 }, create: { helloAssoOrganization: ORGANIZATION }, update: { helloAssoOrganization: ORGANIZATION } });
    // Recorded as validated, refunded since at HelloAsso.
    await db.family.create({
      data: {
        name: 'Rembourse',
        guardians: { create: { firstName: 'Jo', lastName: 'Rembourse', email: 'jo.rembourse@example.org', rank: 'FIRST' } },
        memberships: {
          create: { schoolYearId: year.id, joinedAt: new Date(), helloAssoRef: '70010', status: 'VALIDATED', paymentMeans: 'CARD', origin: 'HELLOASSO' },
        },
      },
    });
  });

  afterEach(async () => {
    await new Promise((resolve) => fake.server.close(resolve));
    await context.app.close();
  });

  it('records a missing order and corrects a refunded one, then finds nothing more', async () => {
    const job = await start();
    const first = await job.run(new Date());
    expect(first).toMatchObject({ status: 'SUCCEEDED', summary: { ordersCompared: 2 } });
    const { differences } = first.summary as { differences: { kind: string; ref: string; membershipId: string }[] };
    expect(differences.map(({ kind, ref }) => [kind, ref])).toEqual([['MISSING', '70001'], ['STATUS', '70010']]);
    expect(differences.every(({ membershipId }) => membershipId)).toBe(true);

    const { db } = context.app;
    expect(await db.family.count()).toBe(2);
    expect(await db.membership.findUnique({ where: { helloAssoRef: '70010' }, select: { status: true } })).toEqual({ status: 'REFUNDED' });
    expect(fake.calls[0]).toBe('POST /oauth2/token');

    const second = await job.run(new Date());
    expect(second).toMatchObject({ status: 'SUCCEEDED', summary: { ordersCompared: 2, differences: [] } });
    expect(await db.family.count()).toBe(2);
  });

  it('records a refusal of the API as a failure, without the credentials nor the answer', async () => {
    const job = await start({ status: 500 });
    const { log, lines } = silentLog();
    await runDueJobs(context.app.db, [job], log, new Date('2026-12-15T10:00:00Z'));
    const [run] = await context.app.db.jobRun.findMany();
    expect(run).toMatchObject({ status: 'FAILED', message: 'HelloAsso a répondu 500 (jeton d’accès).' });
    const everything = JSON.stringify({ run, lines });
    expect(everything).not.toContain(CLIENT.secret);
    expect(everything).not.toContain('body naming');
  });

  it('is skipped, and said so, without credentials', async () => {
    fake = fakeHelloAsso();
    const config = testConfig();
    const job = reconciliationJob({ db: context.app.db, mailer: context.mailer, log: context.app.log, siteUrl: '' }, config);
    expect(await job.run(new Date())).toMatchObject({ status: 'SKIPPED' });

    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    const answer = await call(context, admin, { url: '/api/helloasso/reconciliations' });
    expect(answer.json()).toEqual({ isConfigured: false, runs: [] });
  });
});
