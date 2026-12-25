import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from './config.js';
import { call, insertAccount, signIn, startEmpty } from './testing/callers.js';
import { buildTestApp } from './testing/test-app.js';
import { API_VERSION } from './version.js';

describe('API foundations', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
    app.get('/api/boom', { config: { access: 'public' } }, () => {
      throw new Error('database password is hunter2');
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers the liveness probe', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', version: API_VERSION, commit: null });
  });

  it('gives the deployed commit', async () => {
    const deployed = await buildTestApp({ APP_COMMIT: '496a3cf' });
    const response = await deployed.inject({ method: 'GET', url: '/api/health' });
    await deployed.close();

    expect(response.json()).toMatchObject({ commit: '496a3cf' });
  });

  it('sends hardened security headers', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a JSON body for unknown routes', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/does-not-exist' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'not_found', message: 'Resource not found' });
  });

  it('never leaks internal error details', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/boom' });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('hunter2');
    expect(response.json()).toEqual({ error: 'internal_error', message: 'Internal server error' });
  });

  it('documents routes in the OpenAPI description', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/openapi.json' });
    const document = response.json<{ openapi: string; paths: Record<string, unknown> }>();

    expect(document.openapi).toBe('3.1.0');
    expect(document.paths).toHaveProperty('/api/health');
    expect(document.paths).not.toHaveProperty('/api/openapi.json');
  });

  it('rate limits a client that exceeds its budget', async () => {
    const limited = await buildTestApp({ RATE_LIMIT_MAX: '2' });
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await limited.inject({ method: 'GET', url: '/api/health' });
      statuses.push(response.statusCode);
    }
    await limited.close();

    expect(statuses).toEqual([200, 200, 429]);
  });

  it('counts files apart from calls, with a wider budget', async () => {
    const limited = await buildTestApp({ RATE_LIMIT_MAX: '2' });
    const read = async (url: string) => (await limited.inject({ method: 'GET', url })).statusCode;
    const files: number[] = [];
    for (let attempt = 0; attempt < 21; attempt += 1) files.push(await read('/api/media/missing/file'));
    const calls = [await read('/api/health'), await read('/api/health'), await read('/api/health')];
    await limited.close();

    expect(files).toEqual([...Array<number>(20).fill(404), 429]);
    expect(calls).toEqual([200, 200, 429]);
  });

  it('counts a signed-in session on its own, with a wider budget', async () => {
    const context = await startEmpty({ RATE_LIMIT_MAX: '4' });
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    const reads: number[] = [];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      reads.push((await call(context, admin, { method: 'GET', url: '/api/accounts' })).statusCode);
    }
    // Ten times the budget of an address, then refused like anyone.
    for (let attempt = 12; attempt < 40; attempt += 1) await call(context, admin, { method: 'GET', url: '/api/accounts' });
    const beyond = (await call(context, admin, { method: 'GET', url: '/api/accounts' })).statusCode;
    const anonymous: number[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      anonymous.push((await context.app.inject({ method: 'GET', url: '/api/health' })).statusCode);
    }
    await context.app.close();

    // Twelve reads went beyond the budget of an address, and left that budget whole.
    expect(reads.every((status) => status === 200)).toBe(true);
    expect(beyond).toBe(429);
    expect(anonymous).toEqual([200, 200, 200, 200, 429]);
  });
});

describe('configuration', () => {
  const VALID = {
    DATABASE_URL: 'postgresql://user:hunter2@127.0.0.1:5432/example',
    AUTH_SECRET: 'hunter2-'.repeat(4),
    SMTP_HOST: 'smtp.example.org',
    MAIL_FROM: 'test@example.org',
  };

  it('accepts a complete environment and ignores empty variables', () => {
    const config = loadConfig({ ...VALID, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });

    expect(config.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(config.DEMO_DATA).toBe(false);
  });

  it('rejects an invalid environment without echoing its values', () => {
    expect(() => loadConfig({ ...VALID, PORT: 'secret-not-a-port' })).toThrowError(
      'Invalid environment configuration: PORT',
    );
  });

  it.each([
    ['no database address', 'DATABASE_URL', { DATABASE_URL: '' }],
    ['another kind of database', 'DATABASE_URL', { DATABASE_URL: 'mysql://u:hunter2@host/db' }],
    ['no secret', 'AUTH_SECRET', { AUTH_SECRET: '' }],
    ['a short secret', 'AUTH_SECRET', { AUTH_SECRET: 'hunter2' }],
    [
      'the published example secret in production',
      'AUTH_SECRET',
      {
        NODE_ENV: 'production',
        AUTH_SECRET: 'local-development-secret-do-not-use-elsewhere',
      },
    ],
    ['half of the Google settings', 'GOOGLE_CLIENT_SECRET', { GOOGLE_CLIENT_ID: 'hunter2' }],
    ['a mail user without a password', 'SMTP_PASSWORD', { SMTP_USER: 'hunter2' }],
  ])('refuses to start with %s', (_case, variable, env) => {
    expect(() => loadConfig({ ...VALID, ...env })).toThrowError(
      new RegExp(`^Invalid environment configuration: ${variable}$`),
    );
  });
});
