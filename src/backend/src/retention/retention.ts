import type { FastifyInstance } from 'fastify';
import { isLastActiveAdmin, writeAccounts } from '../accounts/accounts.js';
import type { Database } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';

// Periods set in docs/modele-donnees.md, "Conservation des données personnelles".
// The three years of the audit log are in the migration that protects it, and below.
const YEARS_BEFORE_DISABLING = 2;
const YEARS_FROM_DISABLING_TO_DELETION = 1;
const YEARS_KEEPING_DEAD_TOKENS = 1;

const RUN_EVERY_MS = 24 * 60 * 60 * 1000;

const SYSTEM = { type: 'SYSTEM' } as const;

export interface RetentionReport {
  sessions: number;
  links: number;
  tokens: number;
  auditLines: number;
  disabledAccounts: number;
  deletedAccounts: number;
}

function yearsBefore(date: Date, years: number): Date {
  const result = new Date(date);
  result.setUTCFullYear(result.getUTCFullYear() - years);
  return result;
}

/** No sign-in since the limit. An account never used counts from its creation. */
function unusedSince(limit: Date): Prisma.UserWhereInput {
  return {
    activeSince: { lt: limit },
    OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: limit } }],
  };
}

async function disableUnusedAccounts(db: Database, now: Date): Promise<number> {
  const unused = { ...unusedSince(yearsBefore(now, YEARS_BEFORE_DISABLING)), disabledAt: null };
  const candidates = await db.user.findMany({
    where: unused,
    orderBy: [{ lastLoginAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
    select: { id: true },
  });

  let disabled = 0;
  for (const { id } of candidates) {
    const isDisabled = await writeAccounts(db, SYSTEM, async (tx, audit) => {
      // Read again under the lock: the person may have signed in meanwhile.
      const account = await tx.user.findFirst({ where: { ...unused, id } });
      if (!account || (await isLastActiveAdmin(tx, account))) {
        audit.nothingToRecord();
        return false;
      }
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.user.update({ where: { id }, data: { disabledAt: now } });
      await audit.record({
        action: 'DISABLE',
        objectType: 'ACCOUNT',
        objectId: id,
        summary: `Compte désactivé après ${YEARS_BEFORE_DISABLING} ans sans connexion`,
      });
      return true;
    });
    if (isDisabled) disabled += 1;
  }
  return disabled;
}

async function deleteAbandonedAccounts(db: Database, now: Date): Promise<number> {
  const abandoned = {
    ...unusedSince(yearsBefore(now, YEARS_BEFORE_DISABLING + YEARS_FROM_DISABLING_TO_DELETION)),
    disabledAt: { lt: yearsBefore(now, YEARS_FROM_DISABLING_TO_DELETION) },
  };
  const candidates = await db.user.findMany({ where: abandoned, select: { id: true } });

  let deleted = 0;
  for (const { id } of candidates) {
    deleted += await writeAccounts(db, SYSTEM, async (tx, audit) => {
      const { count } = await tx.user.deleteMany({ where: { ...abandoned, id } });
      if (count === 0) {
        audit.nothingToRecord();
        return 0;
      }
      await audit.record({
        action: 'DELETE',
        objectType: 'ACCOUNT',
        objectId: id,
        summary: 'Compte inactif supprimé au terme de sa durée de conservation',
      });
      return count;
    });
  }
  return deleted;
}

/** Applies every retention period. Safe to run at any time, as often as wanted. */
export async function applyRetention(db: Database, now = new Date()): Promise<RetentionReport> {
  const { count: sessions } = await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const { count: links } = await db.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  const tokenLimit = yearsBefore(now, YEARS_KEEPING_DEAD_TOKENS);
  const { count: tokens } = await db.apiToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: tokenLimit } }, { revokedAt: { lt: tokenLimit } }] },
  });
  // The database's own clock, because its trigger checks the same limit.
  const auditLines = await db.$executeRaw`
    DELETE FROM "audit_log" WHERE "createdAt" < now() - interval '3 years'`;
  const disabledAccounts = await disableUnusedAccounts(db, now);
  const deletedAccounts = await deleteAbandonedAccounts(db, now);
  return { sessions, links, tokens, auditLines, disabledAccounts, deletedAccounts };
}

/** Runs now, then every day until the application closes. A failure waits for the next run. */
export function scheduleRetention(app: FastifyInstance): void {
  const run = async () => {
    try {
      app.log.info({ retention: await applyRetention(app.db) }, 'Retention periods applied');
    } catch (error) {
      app.log.error({ err: error }, 'Retention periods not applied');
    }
  };
  void run();
  setInterval(run, RUN_EVERY_MS).unref();
}
