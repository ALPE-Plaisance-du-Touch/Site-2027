import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { updateAccount } from '../accounts/accounts.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

interface Account {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
}

describe('accounts', () => {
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
  const create = (payload: object) => asAdmin({ method: 'POST', url: '/api/accounts', payload });
  const update = (id: string, payload: object) =>
    asAdmin({ method: 'PATCH', url: `/api/accounts/${id}`, payload });
  const act = (id: string, action: 'disable' | 'enable') =>
    asAdmin({ method: 'POST', url: `/api/accounts/${id}/${action}` });
  const remove = (id: string) => asAdmin({ method: 'DELETE', url: `/api/accounts/${id}` });
  const lastLine = () => context.app.db.auditLog.findFirstOrThrow({ orderBy: { id: 'desc' } });
  const isSignedIn = async (cookie: string) =>
    (await call(context, cookie, { url: '/api/session' })).statusCode === 200;

  it('are created with an explicit role and can sign in at once', async () => {
    const response = await create({
      name: '  Sacha Martin ',
      email: 'Sacha@Example.org',
      role: 'EDITOR',
    });

    expect(response.statusCode).toBe(201);
    const account = response.json<Account>();
    expect(account).toMatchObject({
      name: 'Sacha Martin',
      email: 'sacha@example.org',
      role: 'EDITOR',
      status: 'active',
      origin: 'ADMINISTRATOR',
      lastLoginAt: null,
    });
    expect(await isSignedIn(await signIn(context, 'sacha@example.org'))).toBe(true);
  });

  it('leave a line that names nobody', async () => {
    const { id } = (await create({ name: 'Sacha', email: 's@example.org', role: 'EDITOR' })).json<Account>();
    const line = await lastLine();

    expect(line).toMatchObject({
      authorType: 'ACCOUNT',
      authorId: 'admin',
      action: 'CREATE',
      objectType: 'ACCOUNT',
      objectId: id,
      summary: 'Compte créé avec le rôle Éditeur',
    });
    expect(JSON.stringify(line)).not.toMatch(/Sacha|example\.org/);
  });

  it.each([
    ['no role', { name: 'Sacha', email: 's@example.org' }],
    ['an unknown role', { name: 'Sacha', email: 's@example.org', role: 'OWNER' }],
    ['an invalid address', { name: 'Sacha', email: 'sacha', role: 'EDITOR' }],
    ['a blank name', { name: '   ', email: 's@example.org', role: 'EDITOR' }],
  ])('are refused with %s', async (_case, payload) => {
    expect((await create(payload)).statusCode).toBe(400);
    expect(await context.app.db.user.count()).toBe(1);
  });

  it('cannot share an address, whatever its case', async () => {
    const created = await create({ name: 'Double', email: 'ADMIN@example.org', role: 'READER' });
    await insertAccount(context, 'sacha', 'READER');
    const updated = await update('sacha', { email: 'Admin@Example.org' });

    for (const response of [created, updated]) {
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: 'email_taken' });
    }
  });

  it('are listed with search, filters and pages', async () => {
    await insertAccount(context, 'alix', 'READER');
    await insertAccount(context, 'sacha', 'EDITOR', { name: 'Élodie Martin' });
    await insertAccount(context, 'lou', 'EDITOR', { disabledAt: new Date() });
    const list = async (query: Record<string, string>) => {
      const { items, total } = (await asAdmin({ url: '/api/accounts', query })).json<{
        items: Account[];
        total: number;
      }>();
      return { ids: items.map(({ id }) => id).sort(), total };
    };

    expect((await list({})).total).toBe(4);
    expect((await list({ search: 'martin' })).ids).toEqual(['sacha']);
    expect((await list({ search: 'ALIX@' })).ids).toEqual(['alix']);
    expect((await list({ role: 'EDITOR' })).ids).toEqual(['lou', 'sacha']);
    expect((await list({ role: 'EDITOR', status: 'active' })).ids).toEqual(['sacha']);
    expect((await list({ status: 'disabled' })).ids).toEqual(['lou']);

    const pages = [await list({ pageSize: '3' }), await list({ pageSize: '3', page: '2' })];
    expect(pages.map(({ ids }) => ids.length)).toEqual([3, 1]);
    expect(new Set(pages.flatMap(({ ids }) => ids)).size).toBe(4);
  });

  it('record a role change with its values, and other changes without', async () => {
    await insertAccount(context, 'sacha', 'READER');
    const response = await update('sacha', { name: 'Nouveau nom', role: 'EDITOR' });

    expect(response.json()).toMatchObject({ name: 'Nouveau nom', role: 'EDITOR' });
    const line = await lastLine();
    expect(line.summary).toBe('Compte modifié : nom modifié, rôle changé de Lecteur à Éditeur');
    expect(line.changes).toEqual([
      { field: 'name' },
      { field: 'role', from: 'READER', to: 'EDITOR' },
    ]);
  });

  it('record nothing when nothing changes', async () => {
    await insertAccount(context, 'sacha', 'READER');
    const before = await context.app.db.auditLog.count();

    expect((await update('sacha', { role: 'READER' })).statusCode).toBe(200);
    expect((await act('sacha', 'enable')).statusCode).toBe(200);
    expect(await context.app.db.auditLog.count()).toBe(before);
  });

  it('leave only the new address a way in after a change', async () => {
    await insertAccount(context, 'sacha', 'EDITOR');
    const cookie = await signIn(context, 'sacha@example.org');
    await context.app.db.account.create({
      data: { id: 'g', providerId: 'google', accountId: 'g-1', userId: 'sacha' },
    });
    await call(context, null, {
      method: 'POST',
      url: '/api/auth/sign-in/magic-link',
      payload: { email: 'sacha@example.org' },
    });
    expect(await context.app.db.verification.count()).toBe(1);

    await update('sacha', { email: 'nouvelle@example.org' });

    expect(await isSignedIn(cookie)).toBe(false);
    expect(await context.app.db.account.count()).toBe(0);
    expect(await context.app.db.verification.count()).toBe(0);
    const sent = context.mailer.sent.length;
    await call(context, null, {
      method: 'POST',
      url: '/api/auth/sign-in/magic-link',
      payload: { email: 'sacha@example.org' },
    });
    expect(context.mailer.sent).toHaveLength(sent);
    expect(await isSignedIn(await signIn(context, 'nouvelle@example.org'))).toBe(true);
  });

  it('lose access at once when disabled, and get it back when enabled', async () => {
    await insertAccount(context, 'sacha', 'EDITOR');
    const cookie = await signIn(context, 'sacha@example.org');

    expect((await act('sacha', 'disable')).json()).toMatchObject({ status: 'disabled' });
    expect(await isSignedIn(cookie)).toBe(false);

    expect((await act('sacha', 'enable')).json()).toMatchObject({ status: 'active' });
    // The former session stays closed.
    expect(await isSignedIn(cookie)).toBe(false);
    expect(await isSignedIn(await signIn(context, 'sacha@example.org'))).toBe(true);
  });

  it('are deleted only once disabled', async () => {
    await insertAccount(context, 'sacha', 'EDITOR');

    expect((await remove('sacha')).json()).toMatchObject({ error: 'account_active' });
    await act('sacha', 'disable');
    expect((await remove('sacha')).statusCode).toBe(204);
    expect(await context.app.db.user.count({ where: { id: 'sacha' } })).toBe(0);
    expect((await lastLine()).summary).toBe('Compte supprimé');
  });

  it('answer 404 when unknown', async () => {
    const responses = [
      await asAdmin({ url: '/api/accounts/nobody' }),
      await asAdmin({ url: '/api/accounts/nobody/export' }),
      await update('nobody', { name: 'X' }),
      await act('nobody', 'disable'),
      await act('nobody', 'enable'),
      await remove('nobody'),
    ];

    expect(responses.map(({ statusCode }) => statusCode)).toEqual([404, 404, 404, 404, 404, 404]);
  });

  describe('last administrator', () => {
    it('cannot be demoted, disabled or deleted', async () => {
      await insertAccount(context, 'former', 'ADMIN', { disabledAt: new Date() });
      const responses = [
        await update('admin', { role: 'EDITOR' }),
        await act('admin', 'disable'),
        await remove('admin'),
      ];

      for (const response of responses) {
        expect(response.statusCode).toBe(409);
        expect(response.json()).toMatchObject({ error: 'last_administrator' });
      }
      expect(await isSignedIn(admin)).toBe(true);
    });

    it('survives simultaneous demotions', async () => {
      const ids = ['admin', 'second', 'third', 'fourth', 'fifth'];
      for (const id of ids.slice(1)) await insertAccount(context, id, 'ADMIN');
      // Straight to the function: HTTP would spread the calls and hide an overlap.
      const demotions = await Promise.allSettled(
        ids.map((id) =>
          updateAccount(context.app.db, { type: 'SYSTEM' }, id, { role: 'READER' }),
        ),
      );

      const refused = demotions.filter(({ status }) => status === 'rejected');
      expect(refused).toMatchObject([{ reason: { code: 'last_administrator' } }]);
      expect(await context.app.db.user.count({ where: { role: 'ADMIN' } })).toBe(1);
    });
  });

  it('export everything stored about the person, without secrets', async () => {
    await insertAccount(context, 'sacha', 'EDITOR');
    await signIn(context, 'sacha@example.org');
    await context.app.db.account.create({
      data: { id: 'g', providerId: 'google', accountId: 'g-1', userId: 'sacha' },
    });
    const response = await asAdmin({ url: '/api/accounts/sacha/export' });
    const { token } = await context.app.db.session.findFirstOrThrow({
      where: { userId: 'sacha' },
    });

    const stored = await context.app.db.user.findUniqueOrThrow({ where: { id: 'sacha' } });
    const exported = response.json();
    expect(exported.account).toEqual(JSON.parse(JSON.stringify(stored)));
    expect(exported.sessions).toHaveLength(1);
    expect(exported.linkedSignIns).toMatchObject([{ providerId: 'google', accountId: 'g-1' }]);
    expect(exported.auditLog).toMatchObject([{ action: 'SIGN_IN' }]);
    expect(response.body).not.toContain(token);
  });
});
