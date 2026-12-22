import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '../generated/prisma/client.js';
import { MemoryMailer, SITE_ORIGIN, buildTestApp, resetDatabase } from '../testing/test-app.js';

const KNOWN = 'camille@example.org';
const UNKNOWN = 'inconnu@example.org';
const DISABLED = 'lou@example.org';

let app: FastifyInstance;
let mailer: MemoryMailer;

async function start(env: Record<string, string> = {}): Promise<void> {
  mailer = new MemoryMailer();
  app = await buildTestApp(env, { mailer });
  await resetDatabase(app.db);
}

function createAccount(email: string, role: Role = 'READER', disabledAt: Date | null = null) {
  return app.db.user.create({
    data: {
      id: email,
      name: 'Camille',
      email,
      emailVerified: true,
      role,
      origin: 'ADMINISTRATOR',
      disabledAt,
    },
  });
}

function askForLink(email: string, options: { body?: object; remoteAddress?: string } = {}) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/magic-link',
    headers: { origin: SITE_ORIGIN },
    payload: { email, ...options.body },
    remoteAddress: options.remoteAddress ?? '127.0.0.1',
  });
}

function lastToken(): string {
  const link = /https?:\/\/\S+/.exec(mailer.sent.at(-1)?.text ?? '')?.[0];
  return new URL(link ?? '').searchParams.get('token') ?? '';
}

function openLink(token: string, origin = SITE_ORIGIN) {
  return app.inject({ method: 'POST', url: '/api/auth/magic-link/verify', headers: { origin }, payload: { token } });
}

/** Cookies as the browser would send them back. */
function cookiesOf(response: LightMyRequestResponse): string {
  return response.cookies.map(({ name, value }) => `${name}=${encodeURIComponent(value)}`).join('; ');
}

function readSession(cookie: string) {
  return app.inject({ url: '/api/session', headers: { cookie } });
}

async function signIn(email: string): Promise<string> {
  await askForLink(email);
  return cookiesOf(await openLink(lastToken()));
}

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await app.close();
});

describe('sign-in by e-mail', () => {
  beforeEach(async () => {
    await start();
    await createAccount(KNOWN, 'EDITOR');
    await createAccount(DISABLED, 'EDITOR', new Date());
  });

  it('opens a session with the link received', async () => {
    await askForLink(KNOWN);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe(KNOWN);
    expect(mailer.sent[0]?.text).toContain(`${SITE_ORIGIN}/connexion/confirmer?token=`);

    const opened = await openLink(lastToken());
    expect(opened.statusCode).toBe(302);
    expect(opened.headers.location).toBe(`${SITE_ORIGIN}/admin`);

    const session = await readSession(cookiesOf(opened));
    expect(session.statusCode).toBe(200);
    expect(session.json()).toEqual({
      name: 'Camille',
      email: KNOWN,
      role: 'EDITOR',
      guardianId: null,
      isBureauMember: false,
      isTreasurer: false,
      headOfListSchoolIds: [],
      familyId: null,
    });
    expect(session.headers['cache-control']).toBe('no-store');

    const account = await app.db.user.findUniqueOrThrow({ where: { id: KNOWN } });
    expect(account.lastLoginAt).not.toBeNull();
  });

  it('keeps neither the address nor the browser of the visitor', async () => {
    await signIn(KNOWN);

    const session = await app.db.session.findFirstOrThrow();
    expect(session.ipAddress || null).toBeNull();
    expect(session.userAgent).toBeNull();
  });

  it('sets a cookie that scripts cannot read and other sites do not send', async () => {
    await askForLink(KNOWN);
    const cookie = (await openLink(lastToken())).cookies.find(({ name }) =>
      name.includes('session_token'),
    );

    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
  });

  it('answers the same to a known, unknown or disabled address', async () => {
    const [known, unknown, disabled] = [
      await askForLink(KNOWN),
      await askForLink(UNKNOWN),
      await askForLink(DISABLED),
    ];

    expect(known.statusCode).toBe(202);
    for (const other of [unknown, disabled]) {
      expect(other.statusCode).toBe(known.statusCode);
      expect(other.body).toBe(known.body);
    }
    expect(mailer.sent.map(({ to }) => to)).toEqual([KNOWN]);
    expect(await app.db.user.count()).toBe(2);
  });

  it('does not let a failing mail server reveal a known address', async () => {
    vi.spyOn(mailer, 'send').mockRejectedValue(new Error('refused'));

    expect((await askForLink(KNOWN)).statusCode).toBe(202);
  });

  it('accepts an address whatever its case', async () => {
    await askForLink('Camille@Example.org');

    expect(mailer.sent.map(({ to }) => to)).toEqual([KNOWN]);
    expect((await openLink(lastToken())).headers.location).toBe(`${SITE_ORIGIN}/admin`);
  });

  it('refuses something that is not an address', async () => {
    expect((await askForLink('camille')).statusCode).toBe(400);
  });

  it('uses a link only when the site’s own page posts it, as its form does without JavaScript', async () => {
    await askForLink(KNOWN);
    const token = lastToken();

    const opened = await app.inject({ url: '/api/auth/magic-link/verify', query: { token } });
    expect(opened.statusCode).toBe(404);
    const elsewhere = await app.inject({
      method: 'POST',
      url: '/api/auth/magic-link/verify',
      headers: { origin: 'https://autre-site.example', 'content-type': 'application/x-www-form-urlencoded' },
      payload: `token=${token}`,
    });
    expect(elsewhere.statusCode).toBe(403);
    expect(elsewhere.cookies).toEqual([]);

    const posted = await app.inject({
      method: 'POST',
      url: '/api/auth/magic-link/verify',
      headers: { origin: SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      payload: `token=${token}`,
    });
    expect(posted.headers.location).toBe(`${SITE_ORIGIN}/admin`);
    expect((await readSession(cookiesOf(posted))).statusCode).toBe(200);
  });

  it('refuses a link used twice', async () => {
    await askForLink(KNOWN);
    await openLink(lastToken());
    const again = await openLink(lastToken());

    expect(again.headers.location).toBe(`${SITE_ORIGIN}/connexion?error=INVALID_TOKEN`);
    expect(again.cookies).toEqual([]);
  });

  it('refuses a link after 15 minutes', async () => {
    await askForLink(KNOWN);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * 60 * 1000 });
    const late = await openLink(lastToken());

    expect(late.headers.location).toMatch(`${SITE_ORIGIN}/connexion?error=`);
    expect(late.cookies).toEqual([]);
  });

  it('refuses the link of an account disabled in the meantime', async () => {
    await askForLink(KNOWN);
    await app.db.user.update({ where: { id: KNOWN }, data: { disabledAt: new Date() } });
    const opened = await openLink(lastToken());

    expect(opened.headers.location).toMatch(`${SITE_ORIGIN}/connexion?error=`);
    expect(await app.db.session.count()).toBe(0);
  });

  it('stores no usable link', async () => {
    await askForLink(KNOWN);

    expect(JSON.stringify(await app.db.verification.findMany())).not.toContain(lastToken());
  });

  it('ignores a role or a redirection sent with the request', async () => {
    await askForLink(KNOWN, {
      body: { role: 'ADMIN', callbackURL: 'https://evil.example', name: 'Mallory' },
    });
    const opened = await openLink(lastToken());

    expect(opened.headers.location).toBe(`${SITE_ORIGIN}/admin`);
    expect((await readSession(cookiesOf(opened))).json()).toMatchObject({
      name: 'Camille',
      role: 'EDITOR',
    });
  });
});

describe('session', () => {
  beforeEach(async () => {
    await start();
    await createAccount(KNOWN, 'EDITOR');
  });

  it('is required', async () => {
    const response = await app.inject({ url: '/api/session' });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: 'unauthenticated', message: 'Sign-in required' });
  });

  it('refuses a forged cookie', async () => {
    await signIn(KNOWN);
    const { token } = await app.db.session.findFirstOrThrow();

    expect((await readSession(`better-auth.session_token=${token}.forged`)).statusCode).toBe(401);
  });

  it('follows a role changed in the database', async () => {
    const cookie = await signIn(KNOWN);
    await app.db.user.update({ where: { id: KNOWN }, data: { role: 'READER' } });

    expect((await readSession(cookie)).json()).toMatchObject({ role: 'READER' });
  });

  it('stops as soon as the account is disabled', async () => {
    const cookie = await signIn(KNOWN);
    await app.db.user.update({ where: { id: KNOWN }, data: { disabledAt: new Date() } });

    expect((await readSession(cookie)).statusCode).toBe(401);
  });

  it('ends after 7 days', async () => {
    const cookie = await signIn(KNOWN);
    const day = 24 * 60 * 60 * 1000;
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 6 * day });
    const almost = await readSession(cookie);
    expect(almost.statusCode).toBe(200);

    vi.setSystemTime(Date.now() + 2 * day);
    expect((await readSession(cookie)).statusCode).toBe(401);
  });

  it('closes for good on sign-out', async () => {
    const cookie = await signIn(KNOWN);
    const signedOut = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { origin: SITE_ORIGIN, cookie },
    });

    expect(signedOut.statusCode).toBe(204);
    expect((await readSession(cookie)).statusCode).toBe(401);
  });
});

describe('protection', () => {
  it.each([
    ['another site', { origin: 'https://evil.example' }],
    ['no origin', {}],
  ])('refuses a write from %s', async (_case, headers) => {
    await start();
    await createAccount(KNOWN);
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/magic-link',
      headers,
      payload: { email: KNOWN },
    });

    expect(response.statusCode).toBe(403);
    expect(mailer.sent).toEqual([]);
    expect(await app.db.verification.count()).toBe(0);
  });

  it.each(['/sign-up/email', '/sign-in/email', '/update-user', '/sign-in/social', '/sign-in/google'])(
    'does not expose %s',
    async (path) => {
      await start();
      const response = await app.inject({
        method: 'POST',
        url: `/api/auth${path}`,
        headers: { origin: SITE_ORIGIN },
        payload: { provider: 'google', email: KNOWN, password: 'hunter2hunter2', name: 'M' },
      });

      expect(response.statusCode).toBe(404);
    },
  );

  it('limits the requests for one address, known or not, from anywhere', async () => {
    await start();
    await createAccount(KNOWN);
    const statuses: Record<string, number[]> = { [KNOWN]: [], [UNKNOWN]: [] };
    const bodies: string[] = [];
    for (const email of [KNOWN, UNKNOWN]) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const response = await askForLink(email, { remoteAddress: `203.0.113.${attempt}` });
        statuses[email]?.push(response.statusCode);
        if (response.statusCode === 429) bodies.push(response.body);
      }
    }

    expect(statuses[KNOWN]).toEqual([202, 202, 202, 202, 202, 429]);
    expect(statuses[UNKNOWN]).toEqual(statuses[KNOWN]);
    expect(bodies[0]).toBe(bodies[1]);
    expect(mailer.sent).toHaveLength(5);
  });

  it('limits each visitor separately behind the proxy', async () => {
    await start({ TRUST_PROXY_HOPS: '1' });
    const attempt = (visitor: string, index: number) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/magic-link',
        headers: { origin: SITE_ORIGIN, 'x-forwarded-for': `198.51.100.${index}, ${visitor}` },
        payload: { email: `a${index}@example.org` },
        remoteAddress: '172.18.0.5',
      });
    const first: number[] = [];
    for (let index = 0; index < 21; index += 1) {
      first.push((await attempt('203.0.113.7', index)).statusCode);
    }

    expect(first.slice(0, 20).every((status) => status === 202)).toBe(true);
    expect(first[20]).toBe(429);
    expect((await attempt('203.0.113.8', 30)).statusCode).toBe(202);
  });

  it('uses a secure cookie on an HTTPS site', async () => {
    await start({ PUBLIC_SITE_URL: 'https://site.example.org/' });
    await createAccount(KNOWN);
    await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/magic-link',
      headers: { origin: 'https://site.example.org' },
      payload: { email: KNOWN },
    });
    const opened = await openLink(lastToken(), 'https://site.example.org');

    expect(opened.headers.location).toBe('https://site.example.org/admin');
    expect(opened.cookies.every(({ secure }) => secure)).toBe(true);
    expect(opened.cookies.some(({ name }) => name.startsWith('__Secure-'))).toBe(true);
  });
});

describe('sign-in with Google', () => {
  const GOOGLE = { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' };

  /** Plays the whole journey, with Google's answer replaced by the given profile. */
  async function signInWithGoogle(profile: { email: string; email_verified: boolean }) {
    const started = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/google',
      headers: { origin: SITE_ORIGIN },
    });
    const url = new URL(started.json<{ url: string }>().url);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${SITE_ORIGIN}/api/auth/callback/google`);

    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const idToken = `${encode({ alg: 'RS256' })}.${encode({ sub: 'g-1', name: 'G', ...profile })}.x`;
    vi.stubGlobal('fetch', async () =>
      Response.json({ access_token: 'google-access', id_token: idToken, token_type: 'Bearer' }),
    );
    return app.inject({
      url: '/api/auth/callback/google',
      query: { code: 'code', state: url.searchParams.get('state') ?? '' },
      headers: { cookie: cookiesOf(started) },
    });
  }

  it('is announced only when configured', async () => {
    await start();
    expect((await app.inject({ url: '/api/auth/methods' })).json()).toEqual({ google: false });
    await app.close();

    await start(GOOGLE);
    expect((await app.inject({ url: '/api/auth/methods' })).json()).toEqual({ google: true });
  });

  it('opens the existing account and keeps no Google token', async () => {
    await start(GOOGLE);
    await createAccount(KNOWN, 'EDITOR');
    const returned = await signInWithGoogle({ email: KNOWN, email_verified: true });

    expect(returned.headers.location).toBe(`${SITE_ORIGIN}/admin`);
    expect((await readSession(cookiesOf(returned))).json()).toMatchObject({
      name: 'Camille',
      email: KNOWN,
    });
    expect(await app.db.account.findFirstOrThrow()).toMatchObject({
      providerId: 'google',
      accessToken: null,
      refreshToken: null,
      idToken: null,
    });

    const again = await signInWithGoogle({ email: KNOWN, email_verified: true });
    expect(again.headers.location).toBe(`${SITE_ORIGIN}/admin`);
    expect(await app.db.account.findFirstOrThrow()).toMatchObject({ accessToken: null });
  });

  it.each([
    ['an unknown address', UNKNOWN, true],
    ['a disabled account', DISABLED, true],
    ['an address Google has not verified', KNOWN, false],
  ])('refuses %s', async (_case, email, verified) => {
    await start(GOOGLE);
    await createAccount(KNOWN);
    await createAccount(DISABLED, 'ADMIN', new Date());
    const returned = await signInWithGoogle({ email, email_verified: verified });

    expect(returned.headers.location).toMatch(`${SITE_ORIGIN}/connexion?error=`);
    expect(await app.db.user.count()).toBe(2);
    expect(await app.db.session.count()).toBe(0);
  });

  it('sends a return without a valid state back to the sign-in page', async () => {
    await start(GOOGLE);
    const returned = await app.inject({
      url: '/api/auth/callback/google',
      query: { code: 'code', state: 'forged' },
    });

    expect(returned.statusCode).toBe(302);
    expect(returned.headers.location).toMatch(`${SITE_ORIGIN}/connexion?error=`);
  });
});
