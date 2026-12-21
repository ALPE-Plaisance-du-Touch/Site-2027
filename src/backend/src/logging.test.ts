import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryMailer, SITE_ORIGIN, buildTestApp, resetDatabase } from './testing/test-app.js';

const EMAIL = 'camille@example.org';
const CLIENT_ADDRESS = '203.0.113.7';

describe('logs', () => {
  let app: FastifyInstance;
  let mailer: MemoryMailer;
  let lines: string[];

  beforeEach(async () => {
    lines = [];
    mailer = new MemoryMailer();
    app = await buildTestApp(
      { LOG_LEVEL: 'trace' },
      { mailer, logStream: { write: (line) => lines.push(line) } },
    );
    await resetDatabase(app.db);
    await app.db.user.create({
      data: {
        id: 'u1',
        name: 'Camille',
        email: EMAIL,
        emailVerified: true,
        origin: 'ADMINISTRATOR',
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  function askForLink() {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/magic-link',
      headers: { origin: SITE_ORIGIN },
      payload: { email: EMAIL },
      remoteAddress: CLIENT_ADDRESS,
    });
  }

  it('hold the path, but no token, query, e-mail or client address', async () => {
    await askForLink();
    const token = /token=(\w+)/.exec(mailer.sent[0]?.text ?? '')?.[1] ?? '';
    expect(token).not.toBe('');
    await app.inject({
      method: 'POST',
      url: '/api/auth/magic-link/verify',
      headers: { origin: SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      payload: `token=${token}`,
      remoteAddress: CLIENT_ADDRESS,
    });
    await app.inject({ url: '/api/nowhere?search=Dupont', remoteAddress: CLIENT_ADDRESS });

    const output = lines.join('');
    expect(output).toContain('/api/auth/magic-link/verify');
    for (const secret of [token, EMAIL, 'Dupont', CLIENT_ADDRESS]) {
      expect(output).not.toContain(secret);
    }
  });

  it('hold the HelloAsso notification path without its secret', async () => {
    const secret = 'a-webhook-secret-nobody-reads';
    await app.inject({ method: 'POST', url: `/api/helloasso/notifications/${secret}`, payload: {} });

    const output = lines.join('');
    expect(output).toContain('/api/helloasso/notifications/:secret');
    expect(output).not.toContain(secret);
  });

  it('report a delivery failure without its recipient', async () => {
    vi.spyOn(mailer, 'send').mockRejectedValue(
      Object.assign(new Error(`550 unknown user ${EMAIL}`), { code: 'EENVELOPE', responseCode: 550 }),
    );
    await askForLink();
    await vi.waitFor(() => expect(lines.join('')).toContain('EENVELOPE'));

    expect(lines.join('')).not.toContain(EMAIL);
  });

  it('report an unexpected error by its name and code, never its message', async () => {
    vi.spyOn(app.db, '$queryRaw').mockRejectedValue(
      Object.assign(new Error(`Unique constraint failed on ${EMAIL}`), { name: 'PrismaClientKnownRequestError', code: 'P2002', meta: { target: EMAIL } }),
    );
    expect((await app.inject({ url: '/api/ready' })).statusCode).toBe(503);

    const output = lines.join('');
    expect(output).toContain('PrismaClientKnownRequestError');
    expect(output).toContain('P2002');
    expect(output).not.toContain(EMAIL);
  });
});
