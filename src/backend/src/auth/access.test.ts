import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../testing/test-app.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertBureauMember,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';
import { SCOPES } from './scopes.js';

const CALLERS = ['anonymous', 'reader', 'editor', 'bureau', 'admin', 'token'] as const;
type Caller = (typeof CALLERS)[number];

const REFUSED_TO_ALL_BUT_ADMIN = {
  anonymous: 401,
  reader: 403,
  editor: 403,
  bureau: 403,
  token: 403,
};
const OPEN_TO_TOKENS = { ...REFUSED_TO_ALL_BUT_ADMIN, token: 200 };
const bureauAndAdmin = (status: number) => ({
  ...REFUSED_TO_ALL_BUT_ADMIN,
  bureau: status,
  admin: status,
});
/** Whoever is signed in, about themselves; never a token. */
const everySession = (status: number) => ({ ...bureauAndAdmin(status), reader: status, editor: status });
const bureauAndTokens = (status: number) => ({ ...bureauAndAdmin(status), token: status });
const editorsOnly = (status: number) => ({
  ...REFUSED_TO_ALL_BUT_ADMIN,
  editor: status,
  admin: status,
});
const editorsAndTokens = (status: number) => ({ ...editorsOnly(status), token: status });
const editorsAndBureau = (status: number) => ({ ...editorsOnly(status), bureau: status });
// 404: whoever passes the access rule learns that there is nothing at this address.
const EDITORS_AND_TOKENS = {
  anonymous: 401,
  reader: 403,
  editor: 404,
  bureau: 403,
  admin: 404,
  token: 404,
};

/** Out of the table: calling it there would sign out the callers of the routes that follow. */
const SIGN_OUT_EVERYWHERE = 'POST /api/my-account/sign-out-everywhere';

/** Expected status of every protected route, for every caller. The token holds every scope. */
const ROUTES: [string, InjectOptions, Record<Caller, number>][] = [
  ['GET /api/session', {}, { ...bureauAndAdmin(200), reader: 200, editor: 200 }],
  ['GET /api/my-account', {}, everySession(200)],
  ['PATCH /api/my-account', { payload: {} }, everySession(400)],
  ['PUT /api/my-account/mandates/unknown/display-consent', { payload: {} }, everySession(400)],
  ['PUT /api/my-account/photo', {}, everySession(400)],
  // None of them holds a mandate, but the bureau, who has no photo to remove.
  ['DELETE /api/my-account/photo', {}, { ...everySession(409), bureau: 204 }],
  ['GET /api/accounts', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['GET /api/accounts/target', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['GET /api/accounts/target/export', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  // An empty body: only a caller who passes the access rule learns that it is invalid.
  ['POST /api/accounts', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['PATCH /api/accounts/target', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['POST /api/accounts/target/disable', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['POST /api/accounts/target/enable', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['DELETE /api/accounts/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['GET /api/accounts/target/photo', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['PUT /api/accounts/target/photo', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['DELETE /api/accounts/unknown/photo', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['GET /api/audit-log', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['GET /api/api-tokens', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['GET /api/api-tokens/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['POST /api/api-tokens', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['POST /api/api-tokens/unknown/revoke', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['GET /api/school-years', {}, bureauAndTokens(200)],
  ['GET /api/school-years/unknown', {}, bureauAndTokens(404)],
  ['POST /api/school-years', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/school-years/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/school-years/unknown', {}, bureauAndTokens(404)],
  ['GET /api/schools', {}, { ...bureauAndTokens(200), editor: 200 }],
  ['GET /api/schools/unknown', {}, { ...EDITORS_AND_TOKENS, bureau: 404 }],
  [
    'POST /api/schools',
    { payload: {} },
    { ...EDITORS_AND_TOKENS, editor: 400, admin: 400, token: 400 },
  ],
  [
    'PATCH /api/schools/unknown',
    { payload: {} },
    { ...EDITORS_AND_TOKENS, editor: 400, admin: 400, token: 400 },
  ],
  ['DELETE /api/schools/unknown', {}, EDITORS_AND_TOKENS],
  // Everything stored about a person, and deleting one, stay with the back-office.
  ['GET /api/guardians', {}, bureauAndTokens(200)],
  ['GET /api/guardians/unknown', {}, bureauAndAdmin(404)],
  ['POST /api/guardians', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/guardians/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/guardians/unknown', {}, bureauAndAdmin(404)],
  // The bureau and the treasury of the year (routes/families.test.ts), and programs by scope.
  ['GET /api/families', {}, bureauAndTokens(200)],
  ['GET /api/families/unknown', {}, bureauAndTokens(404)],
  ['POST /api/families', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/families/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/families/unknown', {}, bureauAndTokens(404)],
  ['POST /api/families/unknown/guardians', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/families/unknown/guardians/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/families/unknown/guardians/unknown', {}, bureauAndTokens(404)],
  ['POST /api/families/unknown/children', { payload: {} }, bureauAndTokens(404)],
  ['PATCH /api/families/unknown/children/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/families/unknown/children/unknown', {}, bureauAndTokens(404)],
  ['GET /api/memberships', {}, bureauAndTokens(200)],
  ['GET /api/memberships/summary', {}, bureauAndTokens(200)],
  ['GET /api/memberships/reminders', {}, bureauAndTokens(200)],
  ['GET /api/memberships/unknown', {}, bureauAndTokens(404)],
  ['POST /api/memberships', { payload: {} }, bureauAndTokens(400)],
  ['POST /api/memberships/unknown/payment-received', {}, bureauAndTokens(404)],
  ['PATCH /api/memberships/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/memberships/unknown', {}, bureauAndTokens(404)],
  ['GET /api/proposed-changes', {}, bureauAndTokens(200)],
  // The workflows' token, within an administrator's rights (routes/channels.test.ts).
  ['GET /api/channels', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['PATCH /api/channels/unknown', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 404, token: 404 }],
  ['POST /api/channels/communities', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['POST /api/channels/sync', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['POST /api/channels/lookup', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['GET /api/channels/gaps', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['POST /api/channels/gaps', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['POST /api/channels/gaps/unknown/notification', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['GET /api/channels/unknown/requests', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['POST /api/channels/requests', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['GET /api/channels/invitations', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['POST /api/channels/invitations', { payload: {} }, { ...OPEN_TO_TOKENS, admin: 400, token: 400 }],
  ['GET /api/channels/year', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  // A parent of a family, for their own only: none of these callers has one (routes/my-family.test.ts).
  ['GET /api/my-family', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['PATCH /api/my-family/guardians/unknown', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['POST /api/my-family/guardians', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['POST /api/my-family/guardians/unknown/invite', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['POST /api/my-family/children', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['PATCH /api/my-family/children/unknown', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['DELETE /api/my-family/children/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 403 }],
  ['GET /api/attendance/events', {}, bureauAndTokens(200)],
  ['GET /api/attendance/events/unknown', {}, bureauAndTokens(404)],
  ['POST /api/attendance/events/unknown', { payload: {} }, bureauAndTokens(400)],
  ['GET /api/archives', {}, bureauAndTokens(200)],
  // A year is a number: only a caller who passes the access rule learns that this is none.
  ['GET /api/archives/unknown', {}, bureauAndTokens(400)],
  ['POST /api/archives/generate', {}, bureauAndTokens(200)],
  ['PUT /api/archives/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/archives/unknown', {}, bureauAndTokens(400)],
  ['GET /api/elections', {}, bureauAndTokens(200)],
  ['GET /api/elections/reminders', {}, bureauAndTokens(200)],
  ['GET /api/elections/unknown', {}, bureauAndTokens(404)],
  ['POST /api/elections', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/elections/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/elections/unknown', {}, bureauAndTokens(404)],
  ['POST /api/elections/unknown/candidates', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/elections/unknown/candidates/unknown', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/elections/unknown/candidates/unknown', {}, bureauAndTokens(404)],
  ['GET /api/duplicates', {}, bureauAndTokens(200)],
  ['GET /api/duplicates/unknown', {}, bureauAndTokens(404)],
  ['GET /api/duplicates/unknown/preview', {}, bureauAndTokens(404)],
  ['POST /api/duplicates/detect', {}, bureauAndTokens(200)],
  ['POST /api/duplicates/unknown/merge', { payload: {} }, bureauAndTokens(404)],
  ['POST /api/duplicates/unknown/dismiss', {}, bureauAndTokens(404)],
  ['POST /api/duplicates/dismissed', { payload: {} }, bureauAndTokens(400)],
  ['POST /api/proposed-changes/unknown/accept', {}, bureauAndTokens(404)],
  ['POST /api/proposed-changes/unknown/refuse', {}, bureauAndTokens(404)],
  ['GET /api/helloasso/notifications', {}, bureauAndTokens(200)],
  ['GET /api/helloasso/reconciliations', {}, bureauAndTokens(200)],
  ['GET /api/helloasso/notifications/unknown', {}, bureauAndTokens(404)],
  ['POST /api/helloasso/notifications/unknown/replay', {}, bureauAndTokens(404)],
  // The notification address: administrators only, never a program.
  ['GET /api/helloasso/secret', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['POST /api/helloasso/secret', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  // The token of every scope is an administrator's, so it holds `import:write` (mandates.test.ts).
  ['GET /api/mandates', {}, bureauAndTokens(400)],
  ['GET /api/mandates/unknown', {}, bureauAndTokens(404)],
  ['POST /api/mandates', { payload: {} }, bureauAndTokens(400)],
  ['PATCH /api/mandates/unknown', { payload: {} }, bureauAndTokens(400)],
  ['POST /api/mandates/unknown/move', { payload: {} }, bureauAndTokens(400)],
  ['POST /api/mandates/unknown/end', {}, bureauAndTokens(404)],
  ['POST /api/mandates/renew', { payload: {} }, bureauAndTokens(400)],
  ['DELETE /api/mandates/unknown', {}, bureauAndTokens(404)],
  // A program sends and describes a file; reading and deleting stay with the back-office.
  ['GET /api/media', {}, editorsOnly(200)],
  ['GET /api/media/unknown', {}, editorsOnly(404)],
  ['POST /api/media', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/media/unknown', { payload: {} }, editorsAndTokens(400)],
  ['DELETE /api/media/unknown', {}, editorsOnly(404)],
  ['GET /api/pages', {}, editorsAndTokens(200)],
  ['GET /api/pages/unknown', {}, editorsAndTokens(404)],
  ['POST /api/pages', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/pages/unknown', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/pages/unknown/move', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/pages/unknown/publish', {}, editorsAndTokens(404)],
  ['POST /api/pages/unknown/unpublish', {}, editorsAndTokens(404)],
  ['DELETE /api/pages/unknown', {}, editorsAndTokens(404)],
  ['GET /api/actions', {}, editorsAndTokens(200)],
  ['GET /api/actions/unknown', {}, editorsAndTokens(404)],
  ['POST /api/actions', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/actions/unknown', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/actions/unknown/move', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/actions/unknown/publish', {}, editorsAndTokens(404)],
  ['POST /api/actions/unknown/unpublish', {}, editorsAndTokens(404)],
  ['DELETE /api/actions/unknown', {}, editorsAndTokens(404)],
  ['GET /api/news', {}, editorsAndTokens(200)],
  ['GET /api/news/unknown', {}, editorsAndTokens(404)],
  ['POST /api/news', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/news/unknown', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/news/unknown/publish', {}, editorsAndTokens(404)],
  ['POST /api/news/unknown/unpublish', {}, editorsAndTokens(404)],
  ['DELETE /api/news/unknown', {}, editorsAndTokens(404)],
  ['GET /api/settings', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 200 }],
  ['PATCH /api/settings', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400 }],
  ['GET /api/contact-messages', {}, editorsAndBureau(200)],
  ['GET /api/contact-messages/unknown', {}, editorsAndBureau(404)],
  ['POST /api/contact-messages/unknown/handle', {}, editorsAndBureau(404)],
  ['DELETE /api/contact-messages/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404 }],
  ['GET /api/places', {}, editorsAndTokens(200)],
  ['POST /api/places', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/places/unknown', { payload: {} }, editorsAndTokens(400)],
  ['DELETE /api/places/unknown', {}, editorsAndTokens(404)],
  ['GET /api/redirects', {}, { ...OPEN_TO_TOKENS, admin: 200 }],
  ['GET /api/redirects/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404, token: 404 }],
  ['POST /api/redirects', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400, token: 400 }],
  ['POST /api/redirects/batch', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400, token: 400 }],
  ['PATCH /api/redirects/unknown', { payload: {} }, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 400, token: 400 }],
  ['DELETE /api/redirects/unknown', {}, { ...REFUSED_TO_ALL_BUT_ADMIN, admin: 404, token: 404 }],
  ['GET /api/events', {}, editorsAndTokens(200)],
  ['GET /api/events/unknown', {}, editorsAndTokens(404)],
  ['POST /api/events', { payload: {} }, editorsAndTokens(400)],
  ['PATCH /api/events/unknown', { payload: {} }, editorsAndTokens(400)],
  ['POST /api/events/unknown/publish', {}, editorsAndTokens(404)],
  ['POST /api/events/unknown/unpublish', {}, editorsAndTokens(404)],
  ['DELETE /api/events/unknown', {}, editorsAndTokens(404)],
  // Tokens only: an empty message passes the access rule and is then refused as invalid.
  [
    'POST /api/mcp',
    { payload: {} },
    { anonymous: 401, reader: 401, editor: 401, bureau: 401, admin: 401, token: 400 },
  ],
];

const PUBLIC_ROUTES = [
  'GET /api/health',
  'GET /api/ready',
  'GET /api/openapi.json',
  'GET /api/auth/methods',
  'POST /api/auth/sign-in/magic-link',
  'POST /api/auth/magic-link/verify',
  'POST /api/auth/sign-out',
  // Files are fetched by their identifier, which only a content that shows them gives away.
  'GET /api/media/{id}/file',
  'GET /api/media/{id}/{width}',
  // What the public site reads: published, public and consented only (routes/public.test.ts).
  'GET /api/public/pages/tree',
  'GET /api/public/pages',
  'GET /api/public/actions',
  'GET /api/public/actions/{slug}',
  'GET /api/public/news',
  'GET /api/public/news/{slug}',
  'GET /api/public/events',
  'GET /api/public/events/{slug}',
  'GET /api/public/agenda.ics',
  'GET /api/public/events/{slug}/ics',
  'GET /api/public/sitemap',
  'GET /api/public/schools',
  'GET /api/public/schools/{slug}',
  'GET /api/public/team',
  'GET /api/public/settings',
  'GET /api/public/redirects',
  // The contact form: limits, a hidden field and a filling time (routes/contact.test.ts).
  'POST /api/contact',
  'GET /api/public/membership',
  // HelloAsso: the secret in the address is the access rule (routes/helloasso.test.ts).
  'POST /api/helloasso/notifications/{id}',
];

describe('access rules', () => {
  let context: TestContext;
  const cookies: Partial<Record<Caller, string>> = {};
  let token: string;

  const callAs = (caller: Caller, request: InjectOptions) =>
    caller === 'token'
      ? callWithToken(context, token, request)
      : call(context, cookies[caller] ?? null, request);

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
    // A reader like the other one, but for a mandate.
    await insertBureauMember(context, 'bureau');
    cookies.bureau = await signIn(context, 'bureau@example.org');
    ({ token } = await createToken(context, cookies.admin ?? '', [...SCOPES]));
  });

  afterAll(async () => {
    await context.app.close();
  });

  it.each(ROUTES)('%s', async (route, options, expected) => {
    const [method, url] = route.split(' ') as ['GET', string];
    const statuses: Partial<Record<Caller, number>> = {};
    for (const caller of CALLERS) {
      const response = await callAs(caller, { method, url, ...options });
      statuses[caller] = response.statusCode;
    }

    expect(statuses).toEqual(expected);
  });

  it('covers every route of the application', async () => {
    const documented = (await call(context, null, { url: '/api/openapi.json' })).json<{
      paths: Record<string, Record<string, unknown>>;
    }>();
    const routes = Object.entries(documented.paths).flatMap(([path, methods]) =>
      // Every parameter read as one, whatever its name.
      Object.keys(methods).map(
        (method) => `${method.toUpperCase()} ${path.replace(/\/$/, '').replace(/\{\w+\}/g, '{id}')}`,
      ),
    );
    const tested = [...ROUTES.map(([route]) => route), ...PUBLIC_ROUTES, SIGN_OUT_EVERYWHERE].map((route) =>
      route.replace(/\/(target|unknown)\b/g, '/{id}').replace(/\{\w+\}/g, '{id}'),
    );

    expect(routes.filter((route) => !tested.includes(route))).toEqual([]);
  });

  it('lets each account close its own sessions, and never a token', async () => {
    const [method, url] = SIGN_OUT_EVERYWHERE.split(' ') as ['POST', string];
    expect((await call(context, null, { method, url })).statusCode).toBe(401);
    expect((await callWithToken(context, token, { method, url })).statusCode).toBe(403);
    await insertAccount(context, 'leaving', 'READER');
    const leaving = await signIn(context, 'leaving@example.org');
    expect((await call(context, leaving, { method, url })).statusCode).toBe(204);
  });

  it('never lets a private answer be cached', async () => {
    for (const caller of CALLERS) {
      const response = await callAs(caller, { url: '/api/accounts' });
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('stops the application when a route declares no rule', async () => {
    const app = await buildTestApp();

    expect(() => app.get('/api/forgotten', () => 'secret')).toThrowError(
      'Route GET /api/forgotten declares no access rule',
    );
    expect(() =>
      app.get('/api/open', { config: { access: 'public', scope: 'audit:read' } }, () => 'secret'),
    ).toThrowError('declares a scope without a role');
    await app.close();
  });
});
