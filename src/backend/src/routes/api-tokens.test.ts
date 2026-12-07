import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordAudit } from '../audit/audit.js';
import { authorOf } from '../auth/access.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';
import { SITE_ORIGIN, buildTestApp } from '../testing/test-app.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID = { label: 'Reprise', scopes: ['audit:read'], expiresInDays: 30 };
const READ_LOG = { url: '/api/audit-log' };

describe('API tokens', () => {
  let context: TestContext;
  let admin: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const asAdmin = (request: InjectOptions) => call(context, admin, request);
  const create = (payload: object) => asAdmin({ method: 'POST', url: '/api/api-tokens', payload });
  const revoke = (id: string) => asAdmin({ method: 'POST', url: `/api/api-tokens/${id}/revoke` });
  const statusWith = async (token: string) =>
    (await callWithToken(context, token, READ_LOG)).statusCode;
  const lastLine = () => context.app.db.auditLog.findFirstOrThrow({ orderBy: { id: 'desc' } });

  describe('management', () => {
    it('shows the token once and stores nothing usable', async () => {
      const response = await create({ ...VALID, label: ' Reprise ' });
      expect(response.statusCode).toBe(201);
      const { token, ...shown } = response.json();

      expect(token).toMatch(/^alpe_[\w-]{43}$/);
      expect(shown).toMatchObject({
        label: 'Reprise',
        prefix: token.slice(0, 13),
        scopes: ['audit:read'],
        status: 'active',
        owner: { id: 'admin', name: 'Personne admin' },
        lastUsedAt: null,
      });
      expect(Date.parse(shown.expiresAt) - Date.parse(shown.createdAt)).toBe(30 * DAY_MS);

      const list = await asAdmin({ url: '/api/api-tokens' });
      expect(list.json()).toMatchObject({ total: 1, items: [shown] });
      const read = await asAdmin({ url: `/api/api-tokens/${shown.id}` });
      expect(read.json()).toEqual(shown);
      const stored = await context.app.db.apiToken.findFirstOrThrow();
      for (const text of [list.body, JSON.stringify(stored), JSON.stringify(await lastLine())]) {
        expect(text).not.toContain(token.slice(13));
      }
      expect(list.body).not.toContain(stored.hash);
    });

    it.each([
      ['more than a year', { ...VALID, expiresInDays: 366 }],
      ['no duration', { label: 'X', scopes: ['audit:read'] }],
      ['a past expiry', { ...VALID, expiresInDays: -1 }],
      ['no scope', { ...VALID, scopes: [] }],
      ['an unknown scope', { ...VALID, scopes: ['accounts:write'] }],
      ['a blank label', { ...VALID, label: ' ' }],
    ])('refuses %s', async (_case, payload) => {
      expect((await create(payload)).statusCode).toBe(400);
      expect(await context.app.db.apiToken.count()).toBe(0);
    });

    it('revokes for good, and records it once', async () => {
      const { id, token } = await createToken(context, admin, ['audit:read']);
      expect(await lastLine()).toMatchObject({
        action: 'CREATE',
        objectType: 'API_TOKEN',
        objectId: id,
        authorId: 'admin',
      });
      expect(await statusWith(token)).toBe(200);

      expect((await revoke(id)).json()).toMatchObject({ status: 'revoked' });
      expect(await statusWith(token)).toBe(401);
      const line = await lastLine();
      expect(line).toMatchObject({ action: 'REVOKE', objectId: id, authorId: 'admin' });

      expect((await revoke(id)).statusCode).toBe(200);
      expect((await lastLine()).id).toBe(line.id);
      expect((await revoke('unknown')).statusCode).toBe(404);
    });
  });

  describe('authentication', () => {
    it('opens the routes of its scopes only', async () => {
      const { token } = await createToken(context, admin, ['audit:read']);

      expect(await statusWith(token)).toBe(200);
      const refused = await callWithToken(context, token, { url: '/api/accounts' });
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'insufficient_scope' });
    });

    it('refuses an expired, altered or unknown token', async () => {
      const { id, token } = await createToken(context, admin, ['audit:read']);
      const altered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');

      for (const wrong of [altered, token.slice(0, 13), `${token}x`, 'alpe_unknown', '']) {
        const response = await callWithToken(context, wrong, READ_LOG);
        expect(response.statusCode).toBe(401);
        expect(response.headers['www-authenticate']).toContain('Bearer');
      }
      await context.app.db.apiToken.update({ where: { id }, data: { expiresAt: new Date() } });
      expect(await statusWith(token)).toBe(401);
    });

    it('never exceeds the role of its owner', async () => {
      await insertAccount(context, 'sacha', 'ADMIN');
      const { token } = await createToken(
        context,
        await signIn(context, 'sacha@example.org'),
        ['audit:read'],
      );
      expect(await statusWith(token)).toBe(200);

      await asAdmin({ method: 'PATCH', url: '/api/accounts/sacha', payload: { role: 'EDITOR' } });
      expect(await statusWith(token)).toBe(403);
    });

    it.each([
      ['disabled', { method: 'POST', url: '/api/accounts/sacha/disable' }],
      [
        'given a new address',
        { method: 'PATCH', url: '/api/accounts/sacha', payload: { email: 'n@example.org' } },
      ],
    ] as const)('is revoked when its owner is %s', async (_case, change) => {
      await insertAccount(context, 'sacha', 'ADMIN');
      const cookie = await signIn(context, 'sacha@example.org');
      const { id, token } = await createToken(context, cookie, ['audit:read']);

      expect((await asAdmin(change)).statusCode).toBe(200);
      expect(await statusWith(token)).toBe(401);
      // Enabling the owner again does not bring the token back.
      await asAdmin({ method: 'POST', url: '/api/accounts/sacha/enable' });
      expect(await statusWith(token)).toBe(401);
      expect(
        await context.app.db.auditLog.count({ where: { action: 'REVOKE', objectId: id } }),
      ).toBe(1);
    });

    it('stops working while its owner is disabled, whatever disabled them', async () => {
      const { token } = await createToken(context, admin, ['audit:read']);
      await context.app.db.user.update({
        where: { id: 'admin' },
        data: { disabledAt: new Date() },
      });

      expect(await statusWith(token)).toBe(401);
    });

    it('refuses a request with two identities', async () => {
      const { token } = await createToken(context, admin, ['audit:read']);
      const response = await callWithToken(context, token, {
        ...READ_LOG,
        headers: { cookie: admin },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: 'ambiguous_credentials' });
    });

    it('leaves the origin check in place for everything else', async () => {
      const { token } = await createToken(context, admin, ['audit:read']);
      const write = { method: 'POST', url: '/api/accounts', payload: {} } as const;
      const headers = { origin: 'https://evil.example' };

      // A session, a public route with a token, and another authorization scheme.
      const refusedByOrigin = [
        await context.app.inject({ ...write, headers: { ...headers, cookie: admin } }),
        await callWithToken(context, token, { method: 'POST', url: '/api/auth/sign-out' }),
        await context.app.inject({
          ...write,
          headers: { ...headers, cookie: admin, authorization: 'Basic eDp5' },
        }),
      ];
      for (const response of refusedByOrigin) {
        expect(response.json()).toMatchObject({ error: 'forbidden_origin' });
      }
    });

    it('leaves sessions alone behind another authorization scheme', async () => {
      const response = await context.app.inject({
        ...READ_LOG,
        headers: { origin: SITE_ORIGIN, cookie: admin, authorization: 'Basic eDp5' },
      });
      expect(response.statusCode).toBe(200);
    });

    it('notes its last use, at most once a minute', async () => {
      const { id, token } = await createToken(context, admin, ['audit:read']);
      const { db } = context.app;
      const lastUse = async () =>
        (await db.apiToken.findUniqueOrThrow({ where: { id } })).lastUsedAt?.getTime() ?? 0;

      await statusWith(token);
      const first = await lastUse();
      expect(Date.now() - first).toBeLessThan(10_000);
      await statusWith(token);
      expect(await lastUse()).toBe(first);

      const old = new Date(Date.now() - 61_000);
      await db.apiToken.update({ where: { id }, data: { lastUsedAt: old } });
      await statusWith(token);
      expect(await lastUse()).toBeGreaterThan(old.getTime());
    });

    it('signs its writes itself, under its label', async () => {
      // No route of the API lets a token write yet: a second application adds one.
      const app = await buildTestApp();
      app.post(
        '/api/probe',
        { config: { access: 'ADMIN', scope: 'audit:read' } },
        async (request) => {
          await recordAudit(app.db, authorOf(request), {
            action: 'UPDATE',
            objectType: 'ACCOUNT',
            objectId: 'admin',
            summary: 'Essai',
          });
          return {};
        },
      );
      const { id, token } = await createToken(context, admin, ['audit:read']);
      const written = await app.inject({
        method: 'POST',
        url: '/api/probe',
        headers: { authorization: `Bearer ${token}` },
      });
      await app.close();
      expect(written.statusCode).toBe(200);

      const { items } = (await callWithToken(context, token, READ_LOG)).json();
      expect(items[0].author).toEqual({ type: 'TOKEN', id, name: 'Essai' });
      expect(items[1].object).toEqual({ type: 'API_TOKEN', id, name: 'Essai' });

      // What a token did belongs to its owner's data.
      const { apiTokens, auditLog } = (
        await asAdmin({ url: '/api/accounts/admin/export' })
      ).json();
      expect(apiTokens).toMatchObject([{ id, label: 'Essai' }]);
      expect(apiTokens[0]).not.toHaveProperty('hash');
      expect(auditLog.at(-1)).toMatchObject({ action: 'UPDATE', summary: 'Essai' });
    });
  });
});
