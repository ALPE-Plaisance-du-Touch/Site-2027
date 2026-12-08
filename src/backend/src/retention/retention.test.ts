import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';
import { applyRetention } from './retention.js';

const NOW = new Date('2030-06-15T12:00:00Z');

function ago({ years = 0, days = 0 }: { years?: number; days?: number }): Date {
  const date = new Date(NOW);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

describe('retention', () => {
  let context: TestContext;

  beforeEach(async () => {
    context = await startEmpty();
  });

  afterEach(async () => {
    await context.app.close();
  });

  const statuses = async () =>
    Object.fromEntries(
      (await context.app.db.user.findMany({ orderBy: { id: 'asc' } })).map((account) => [
        account.id,
        account.disabledAt ? 'disabled' : 'active',
      ]),
    );

  it('disables accounts unused for 2 years and deletes them a year later', async () => {
    const old = { activeSince: ago({ years: 5 }) };
    await insertAccount(context, 'recent', 'ADMIN', { ...old, lastLoginAt: ago({ days: 1 }) });
    await insertAccount(context, 'almost', 'EDITOR', {
      ...old,
      lastLoginAt: ago({ years: 2, days: -1 }),
    });
    await insertAccount(context, 'unused', 'EDITOR', {
      ...old,
      lastLoginAt: ago({ years: 2, days: 1 }),
    });
    await insertAccount(context, 'never-used', 'READER', {
      activeSince: ago({ years: 2, days: 1 }),
    });
    await insertAccount(context, 'just-created', 'READER', { activeSince: ago({ days: 1 }) });
    await insertAccount(context, 'abandoned', 'EDITOR', {
      ...old,
      lastLoginAt: ago({ years: 3, days: 1 }),
      disabledAt: ago({ years: 1, days: 1 }),
    });
    await insertAccount(context, 'disabled-recently', 'EDITOR', {
      ...old,
      lastLoginAt: ago({ years: 3, days: 1 }),
      disabledAt: ago({ days: 30 }),
    });

    expect(await applyRetention(context.app.db, NOW)).toMatchObject({
      disabledAccounts: 2,
      deletedAccounts: 1,
    });
    expect(await statuses()).toEqual({
      recent: 'active',
      almost: 'active',
      unused: 'disabled',
      'never-used': 'disabled',
      'just-created': 'active',
      'disabled-recently': 'disabled',
    });

    const lines = await context.app.db.auditLog.findMany();
    expect(lines.every(({ authorType }) => authorType === 'SYSTEM')).toBe(true);
    expect(lines.map(({ action, objectId }) => `${action} ${objectId}`).sort()).toEqual([
      'DELETE abandoned',
      'DISABLE never-used',
      'DISABLE unused',
    ]);

    // Nothing left to do: a second run changes and records nothing.
    expect(await applyRetention(context.app.db, NOW)).toMatchObject({
      disabledAccounts: 0,
      deletedAccounts: 0,
    });
  });

  it('always leaves an administrator, the one seen last', async () => {
    await insertAccount(context, 'older', 'ADMIN', {
      activeSince: ago({ years: 6 }),
      lastLoginAt: ago({ years: 5 }),
    });
    await insertAccount(context, 'newer', 'ADMIN', {
      activeSince: ago({ years: 6 }),
      lastLoginAt: ago({ years: 3 }),
    });
    await applyRetention(context.app.db, NOW);

    expect(await statuses()).toEqual({ older: 'disabled', newer: 'active' });
  });

  it('gives a reactivated account its time back', async () => {
    const past = new Date('2020-01-01T00:00:00Z');
    await insertAccount(context, 'admin', 'ADMIN');
    await insertAccount(context, 'back', 'EDITOR', {
      activeSince: past,
      lastLoginAt: past,
      disabledAt: past,
    });
    await call(context, await signIn(context, 'admin@example.org'), {
      method: 'POST',
      url: '/api/accounts/back/enable',
    });
    await applyRetention(context.app.db);

    expect(await statuses()).toMatchObject({ back: 'active' });
  });

  it('deletes expired sessions and links, and keeps the others', async () => {
    await insertAccount(context, 'camille', 'ADMIN', { activeSince: NOW });
    const { db } = context.app;
    for (const [id, expiresAt] of [
      ['expired', ago({ days: 1 })],
      ['valid', ago({ days: -1 })],
    ] as const) {
      await db.session.create({ data: { id, token: id, userId: 'camille', expiresAt } });
      await db.verification.create({ data: { id, identifier: id, value: '{}', expiresAt } });
    }

    expect(await applyRetention(db, NOW)).toMatchObject({ sessions: 1, links: 1 });
    expect(await db.session.findMany({ select: { id: true } })).toEqual([{ id: 'valid' }]);
    expect(await db.verification.findMany({ select: { id: true } })).toEqual([{ id: 'valid' }]);
  });

  it('deletes API tokens a year after they stopped working', async () => {
    await insertAccount(context, 'camille', 'ADMIN', { activeSince: NOW });
    const { db } = context.app;
    const overAYearAgo = ago({ years: 1, days: 1 });
    const underAYearAgo = ago({ years: 1, days: -1 });
    for (const [id, expiresAt, revokedAt] of [
      ['long-expired', overAYearAgo, null],
      ['long-revoked', underAYearAgo, overAYearAgo],
      ['expired', underAYearAgo, null],
      ['revoked', ago({ days: -1 }), underAYearAgo],
      ['active', ago({ days: -1 }), null],
    ] as const) {
      await db.apiToken.create({
        data: { id, label: id, prefix: id, hash: id, ownerId: 'camille', expiresAt, revokedAt },
      });
    }

    expect(await applyRetention(db, NOW)).toMatchObject({ tokens: 2 });
    const left = await db.apiToken.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
    expect(left.map(({ id }) => id)).toEqual(['active', 'expired', 'revoked']);
  });

  it('deletes audit lines after 3 years', async () => {
    const { db } = context.app;
    // The database compares with its own clock, so these dates are relative to today.
    for (const [summary, days] of [
      ['old', 3 * 366 + 1],
      ['recent', 3 * 365 - 1],
    ] as const) {
      await db.auditLog.create({
        data: {
          createdAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
          authorType: 'SYSTEM',
          action: 'UPDATE',
          objectType: 'ACCOUNT',
          objectId: 'x',
          summary,
        },
      });
    }

    expect(await applyRetention(db)).toMatchObject({ auditLines: 1 });
    expect((await db.auditLog.findMany()).map(({ summary }) => summary)).toEqual(['recent']);
  });

  it('deletes guardians 3 years after their last mandated year, and keeps the functions', async () => {
    const { db } = context.app;
    await insertAccount(context, 'admin', 'ADMIN', { lastLoginAt: NOW });
    // In June 2030, the year in progress is 2029-2030: 2026-2027 ended less than 3 years ago.
    for (const firstYear of [2025, 2026]) {
      await db.schoolYear.create({ data: { id: `year-${firstYear}`, firstYear } });
    }
    const person = (id: string, mandatedYears: number[], createdAt: Date) =>
      db.guardian.create({
        data: {
          id,
          firstName: id,
          lastName: 'Exemple',
          createdAt,
          mandates: {
            create: mandatedYears.map((firstYear) => ({
              schoolYearId: `year-${firstYear}`,
              function: 'TREASURER' as const,
              body: 'BUREAU' as const,
              position: 1,
              notes: `Note sur ${id}`,
            })),
          },
        },
      });
    await person('kept', [2025, 2026], ago({ years: 5 }));
    await person('former', [2025], ago({ years: 5 }));
    await person('never-mandated', [], ago({ years: 3, days: 1 }));
    await person('new', [], ago({ years: 3, days: -1 }));
    const remaining = async () =>
      (await db.guardian.findMany({ orderBy: { id: 'asc' } })).map(({ id }) => id);

    // 2025-2026 ended on 31 August 2026: until 31 August 2029, its members are kept.
    await applyRetention(db, new Date('2029-08-31T21:59:59Z'));
    expect(await remaining()).toEqual(['former', 'kept', 'never-mandated', 'new']);

    expect(await applyRetention(db, NOW)).toMatchObject({ guardians: 2 });
    expect(await remaining()).toEqual(['kept', 'new']);
    expect(await applyRetention(db, NOW)).toMatchObject({ guardians: 0 });
    const mandates = await db.mandate.findMany({ orderBy: { guardianId: 'asc' } });
    expect(mandates.map(({ guardianId, notes }) => [guardianId, notes])).toEqual([
      ['kept', 'Note sur kept'],
      ['kept', 'Note sur kept'],
      [null, null],
    ]);
  });
});
