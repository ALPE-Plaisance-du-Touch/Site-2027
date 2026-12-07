import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../testing/test-app.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const CALLERS = ['anonymous', 'reader', 'editor', 'admin'] as const;
type Caller = (typeof CALLERS)[number];

const REFUSED_TO_ALL_BUT_ADMIN = { anonymous: 401, reader: 403, editor: 403 };

/** Expected status of every protected route, for every caller. */
const ROUTES: [string, InjectOptions, Record<Caller, number>][] = [
  ['GET /api/session', {}, { anonymous: 401, reader: 200, editor: 200, admin: 200 }],
  ['GET /api/accounts', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['GET /api/accounts/target', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['GET /api/accounts/target/export', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  // An empty body: only a caller who passes the access rule learns that it is invalid.
  ['POST /api/accounts', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['PATCH /api/accounts/target', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['POST /api/accounts/target/disable', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['POST /api/accounts/target/enable', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['DELETE /api/accounts/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['GET /api/audit-log', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
];

const PUBLIC_ROUTES = [
  'GET /api/health',
  'GET /api/ready',
  'GET /api/openapi.json',
  'GET /api/auth/methods',
  'POST /api/auth/sign-in/magic-link',
  'GET /api/auth/magic-link/verify',
  'POST /api/auth/sign-out',
];

describe('access rules', () => {
  let context: TestContext;
  const cookies: Record<Caller, string | null> = {
    anonymous: null,
    reader: null,
    editor: null,
    admin: null,
  };

  beforeAll(async () => {
    context = await startEmpty();
    await insertAccount(context, 'target', 'READER');
    for (const [id, role] of [
      ['reader', 'READER'],
      ['editor', 'EDITOR'],
      ['admin', 'ADMIN'],
    ] as const) {
      await insertAccount(context, id, role);
      cookies[id] = await signIn(context, `${id}@example.org`);
    }
  });

  afterAll(async () => {
    await context.app.close();
  });

  it.each(ROUTES)('%s', async (route, options, expected) => {
    const [method, url] = route.split(' ') as ['GET', string];
    const statuses: Partial<Record<Caller, number>> = {};
    for (const caller of CALLERS) {
      const response = await call(context, cookies[caller], { method, url, ...options });
      statuses[caller] = response.statusCode;
    }

    expect(statuses).toEqual(expected);
  });

  it('covers every route of the application', async () => {
    const documented = (await call(context, null, { url: '/api/openapi.json' })).json<{
      paths: Record<string, Record<string, unknown>>;
    }>();
    const routes = Object.entries(documented.paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${path.replace(/\/$/, '')}`),
    );
    const tested = [...ROUTES.map(([route]) => route), ...PUBLIC_ROUTES].map((route) =>
      route.replace(/\/(target|unknown)\b/, '/{id}'),
    );

    expect(routes.filter((route) => !tested.includes(route))).toEqual([]);
  });

  it('never lets a private answer be cached', async () => {
    for (const caller of CALLERS) {
      const response = await call(context, cookies[caller], { url: '/api/accounts' });
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('stops the application when a route declares no rule', async () => {
    const app = await buildTestApp();

    expect(() => app.get('/api/forgotten', () => 'secret')).toThrowError(
      'Route GET /api/forgotten declares no access rule',
    );
    await app.close();
  });
});
