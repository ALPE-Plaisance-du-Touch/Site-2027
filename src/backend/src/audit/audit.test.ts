import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../testing/test-app.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';
import { writeWithAudit, type AuditEntry } from './audit.js';

const SYSTEM = { type: 'SYSTEM' } as const;
const ENTRY: AuditEntry = {
  action: 'UPDATE',
  objectType: 'ACCOUNT',
  objectId: 'camille',
  summary: 'Essai',
};

describe('audit log', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await startEmpty();
  });

  beforeEach(async () => {
    await resetDatabase(context.app.db);
    await insertAccount(context, 'camille', 'EDITOR');
  });

  afterAll(async () => {
    await context.app.close();
  });

  const readName = async () =>
    (await context.app.db.user.findUniqueOrThrow({ where: { id: 'camille' } })).name;

  it('keeps the change and its line together', async () => {
    await writeWithAudit(context.app.db, SYSTEM, async (tx, audit) => {
      await tx.user.update({ where: { id: 'camille' }, data: { name: 'Changé' } });
      await audit.record(ENTRY);
    });

    expect(await readName()).toBe('Changé');
    expect(await context.app.db.auditLog.count()).toBe(1);
  });

  it('keeps neither when the write fails after its line', async () => {
    const write = writeWithAudit(context.app.db, SYSTEM, async (tx, audit) => {
      await tx.user.update({ where: { id: 'camille' }, data: { name: 'Changé' } });
      await audit.record(ENTRY);
      throw new Error('late failure');
    });

    await expect(write).rejects.toThrowError('late failure');
    expect(await readName()).toBe('Personne camille');
    expect(await context.app.db.auditLog.count()).toBe(0);
  });

  it('rolls back a write that records nothing', async () => {
    const write = writeWithAudit(context.app.db, SYSTEM, (tx) =>
      tx.user.update({ where: { id: 'camille' }, data: { name: 'Changé' } }),
    );

    await expect(write).rejects.toThrowError('no audit entry');
    expect(await readName()).toBe('Personne camille');
  });

  it('cannot be changed, even in SQL', async () => {
    const { db } = context.app;
    await writeWithAudit(db, SYSTEM, (_tx, audit) => audit.record(ENTRY));

    await expect(db.$executeRaw`UPDATE "audit_log" SET summary = 'Autre'`).rejects.toThrowError(
      'append-only',
    );
    await expect(db.$executeRaw`DELETE FROM "audit_log"`).rejects.toThrowError('append-only');
    expect((await db.auditLog.findFirstOrThrow()).summary).toBe('Essai');
  });

  it('records sign-ins and sign-outs', async () => {
    const cookie = await signIn(context, 'camille@example.org');
    await call(context, cookie, { method: 'POST', url: '/api/auth/sign-out' });
    // Nobody is signed in any more: nothing to record.
    await call(context, cookie, { method: 'POST', url: '/api/auth/sign-out' });

    const lines = await context.app.db.auditLog.findMany({ orderBy: { id: 'asc' } });
    expect(lines.map(({ action, authorId }) => [action, authorId])).toEqual([
      ['SIGN_IN', 'camille'],
      ['SIGN_OUT', 'camille'],
    ]);
  });

  it('refuses a sign-in it cannot record', async () => {
    const { db } = context.app;
    await db.$executeRaw`ALTER TABLE "audit_log" RENAME TO "audit_log_away"`;
    try {
      expect(await signIn(context, 'camille@example.org')).toBe('');
      expect(await db.session.count()).toBe(0);
    } finally {
      await db.$executeRaw`ALTER TABLE "audit_log_away" RENAME TO "audit_log"`;
    }
  });
});
