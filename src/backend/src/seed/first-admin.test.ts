import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, resetDatabase, testConfig } from '../testing/test-app.js';
import { seedDemoAccounts } from './demo.js';
import { ensureFirstAdmin } from './first-admin.js';

describe('seeds', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app.db);
  });

  afterAll(async () => {
    await app.close();
  });

  const listAdmins = () =>
    app.db.user.findMany({
      where: { role: 'ADMIN', disabledAt: null },
      select: { email: true, emailVerified: true },
    });

  it('creates the first administrator once', async () => {
    expect(await ensureFirstAdmin(app.db, 'Premier@Example.org')).toBe(true);
    expect(await ensureFirstAdmin(app.db, 'second@example.org')).toBe(false);

    expect(await listAdmins()).toEqual([{ email: 'premier@example.org', emailVerified: true }]);
  });

  it('promotes the account when the address already has one', async () => {
    await app.db.user.create({
      data: { id: 'u1', name: 'Camille', email: 'camille@example.org', origin: 'ADMINISTRATOR' },
    });

    expect(await ensureFirstAdmin(app.db, 'camille@example.org')).toBe(true);
    expect(await app.db.user.count()).toBe(1);
    expect(await listAdmins()).toHaveLength(1);
  });

  it('refuses to create demonstration accounts unless asked', async () => {
    await expect(seedDemoAccounts(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    expect(await app.db.user.count()).toBe(0);
  });

  it('creates one demonstration account per role and one disabled, once', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });

    expect(await seedDemoAccounts(app.db, config)).toBe(4);
    expect(await seedDemoAccounts(app.db, config)).toBe(0);
    const active = await app.db.user.findMany({ where: { disabledAt: null } });
    expect(active.map(({ role }) => role).sort()).toEqual(['ADMIN', 'EDITOR', 'READER']);
  });
});
