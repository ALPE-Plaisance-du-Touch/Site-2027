import { isLastActiveAdmin, writeAccounts } from '../accounts/accounts.js';
import { eraseFormerPortraits } from '../accounts/my-account.js';
import { writeWithAudit } from '../audit/audit.js';
import type { Database } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { daily, type Job } from '../jobs/jobs.js';
import { eraseGuardian, writeMandates } from '../reference/guardians.js';
import { currentFirstYear } from '../reference/school-years.js';

// Periods set in docs/modele-donnees.md, "Conservation des données personnelles".
// The three years of the audit log are in the migration that protects it, and below.
const YEARS_BEFORE_DISABLING = 2;
const YEARS_FROM_DISABLING_TO_DELETION = 1;
const YEARS_KEEPING_DEAD_TOKENS = 1;
const YEARS_KEEPING_GUARDIANS = 3;
// Families, their parents, memberships and children: three years after their last year joined.
const YEARS_KEEPING_FAMILIES = 3;
// A candidate not linked to a person: one year after the year of its list.
const YEARS_KEEPING_CANDIDATES = 1;
// Notifications, channel requests and gaps, handled contact messages, job runs.
const MONTHS_KEEPING_RECORDS = 12;

const SYSTEM = { type: 'SYSTEM' } as const;

export interface RetentionReport {
  sessions: number;
  links: number;
  tokens: number;
  auditLines: number;
  disabledAccounts: number;
  deletedAccounts: number;
  guardians: number;
  portraits: number;
  families: number;
  candidates: number;
  notifications: number;
  channelRequests: number;
  channelGaps: number;
  contactMessages: number;
  jobRuns: number;
}

function monthsBefore(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() - months);
  return result;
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

/**
 * Counts from the end of the last year with a mandate, or from the creation without any. Work
 * package 5 will count from memberships.
 */
async function deleteFormerGuardians(db: Database, now: Date): Promise<number> {
  const former: Prisma.GuardianWhereInput = {
    // A parent of a family goes with it: see deleteFormerFamilies.
    familyId: null,
    OR: [
      {
        mandates: {
          some: {},
          // A year ends when the next one starts: hence one more than the period.
          every: {
            schoolYear: { firstYear: { lt: currentFirstYear(now) - YEARS_KEEPING_GUARDIANS } },
          },
        },
      },
      { mandates: { none: {} }, createdAt: { lt: yearsBefore(now, YEARS_KEEPING_GUARDIANS) } },
    ],
  };
  const candidates = await db.guardian.findMany({ where: former, select: { id: true } });

  let deleted = 0;
  for (const { id } of candidates) {
    deleted += await writeMandates(db, SYSTEM, async (tx, audit) => {
      // Read again under the lock: the person may have received a mandate meanwhile.
      if ((await tx.guardian.count({ where: { ...former, id } })) === 0) {
        audit.nothingToRecord();
        return 0;
      }
      await eraseGuardian(tx, audit, id);
      await audit.record({
        action: 'DELETE',
        objectType: 'GUARDIAN',
        objectId: id,
        summary: 'Personne supprimée au terme de sa durée de conservation',
      });
      return 1;
    });
  }
  return deleted;
}

/** A person who still has a function: a mandate of the last years, or the head of a recent list. */
function stillServing(now: Date): Prisma.GuardianWhereInput {
  const recent = { schoolYear: { firstYear: { gte: currentFirstYear(now) - YEARS_KEEPING_GUARDIANS } } };
  return { OR: [{ mandates: { some: recent } }, { candidacies: { some: { list: recent } } }] };
}

/**
 * Three years after the end of the last year a family joined, or after its creation when it never
 * did: the family goes with its memberships and children, and its parents with it, unless one still
 * serves, who stays without a family.
 */
async function deleteFormerFamilies(db: Database, now: Date): Promise<number> {
  const former: Prisma.FamilyWhereInput = {
    OR: [
      {
        memberships: {
          some: {},
          every: { schoolYear: { firstYear: { lt: currentFirstYear(now) - YEARS_KEEPING_FAMILIES } } },
        },
      },
      { memberships: { none: {} }, createdAt: { lt: yearsBefore(now, YEARS_KEEPING_FAMILIES) } },
    ],
  };
  const candidates = await db.family.findMany({ where: former, select: { id: true } });

  let deleted = 0;
  for (const { id } of candidates) {
    deleted += await writeMandates(db, SYSTEM, async (tx, audit) => {
      // The count is recorded once for all families: see applyRetention.
      audit.nothingToRecord();
      // Read again under the lock: the family may have joined meanwhile.
      if ((await tx.family.count({ where: { ...former, id } })) === 0) return 0;
      const serving = await tx.guardian.findMany({ where: { familyId: id, ...stillServing(now) }, select: { id: true } });
      await tx.guardian.updateMany({ where: { id: { in: serving.map((person) => person.id) } }, data: { familyId: null, rank: null } });
      for (const parent of await tx.guardian.findMany({ where: { familyId: id }, select: { id: true } })) {
        await eraseGuardian(tx, audit, parent.id);
      }
      await tx.membership.deleteMany({ where: { familyId: id } });
      await tx.family.delete({ where: { id } });
      return 1;
    });
  }
  return deleted;
}

/** Records the deletions of each kind, one line per kind: what they were is gone. */
async function recordCounts(db: Database, counts: Record<string, number>): Promise<void> {
  const LABELS: Record<string, string> = {
    families: 'familles, avec leurs parents, adhésions et enfants',
    candidates: 'candidats non rattachés à une fiche',
    notifications: 'notifications HelloAsso',
    channelRequests: 'demandes des canaux',
    channelGaps: 'écarts des canaux',
    contactMessages: 'messages de contact traités',
  };
  const done = Object.entries(counts).filter(([kind, count]) => count > 0 && LABELS[kind]);
  if (done.length === 0) return;
  await writeWithAudit(db, SYSTEM, async (_tx, audit) => {
    for (const [kind, count] of done) {
      await audit.record({
        action: 'DELETE',
        objectType: 'RETENTION',
        objectId: kind,
        summary: `${count} ${LABELS[kind]} supprimé(e)s au terme de leur durée de conservation`,
      });
    }
  });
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
  const families = await deleteFormerFamilies(db, now);
  const guardians = await deleteFormerGuardians(db, now);
  const portraits = await eraseFormerPortraits(db, SYSTEM, now);
  const monthsAgo = monthsBefore(now, MONTHS_KEEPING_RECORDS);
  const { count: candidates } = await db.candidate.deleteMany({
    where: { guardianId: null, list: { schoolYear: { firstYear: { lt: currentFirstYear(now) - YEARS_KEEPING_CANDIDATES } } } },
  });
  const { count: notifications } = await db.helloAssoNotification.deleteMany({ where: { receivedAt: { lt: monthsAgo } } });
  const { count: channelRequests } = await db.channelRequest.deleteMany({
    where: { OR: [{ decidedAt: { lt: monthsAgo } }, { decidedAt: null, requestedAt: { lt: monthsAgo } }] },
  });
  const { count: channelGaps } = await db.channelGap.deleteMany({ where: { lastSeenAt: { lt: monthsAgo } } });
  const { count: contactMessages } = await db.contactMessage.deleteMany({ where: { state: 'HANDLED', handledAt: { lt: monthsAgo } } });
  const { count: jobRuns } = await db.jobRun.deleteMany({ where: { startedAt: { lt: monthsAgo } } });
  const removed = { families, candidates, notifications, channelRequests, channelGaps, contactMessages };
  await recordCounts(db, removed);
  return { sessions, links, tokens, auditLines, disabledAccounts, deletedAccounts, guardians, portraits, ...removed, jobRuns };
}

/** Every day in Paris, through the job runner: a failed day is tried again at the next tick. */
export function retentionJob(db: Database): Job {
  return {
    name: 'retention',
    periodOf: daily,
    async run(now) {
      return { status: 'SUCCEEDED', summary: { ...(await applyRetention(db, now)) } };
    },
  };
}
