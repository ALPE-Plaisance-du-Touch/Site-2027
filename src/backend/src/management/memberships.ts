import type { FastifyBaseLogger } from 'fastify';
import { writeWithAudit, type AuditAuthor, type Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type {
  MembershipOrigin,
  MembershipStatus,
  PaymentMeans,
  Prisma,
} from '../generated/prisma/client.js';
import { describeMailError, type Mailer } from '../mail/mailer.js';
import { membershipFirstYear } from '../reference/school-years.js';
import { doubleMembershipEmail } from './double-membership-email.js';
import { FAMILY_MANAGERS, writeFamilies } from './families.js';
import { COUNTED, NOT_UNDONE, familyPath, isRenewalOpen, memberQuality } from './member-quality.js';

/** Who manages memberships: the bureau, and the treasury of the year, as for families. */
export const MEMBERSHIP_MANAGERS = FAMILY_MANAGERS;

const SYSTEM: AuditAuthor = { type: 'SYSTEM' };

/** How the audit log names each field of a membership. Values never go there. */
const FIELDS = {
  status: 'statut',
  comment: 'commentaire',
  paymentReceivedAt: 'règlement reçu',
} as const;

/** Paid by hand: someone of the treasury marks the payment received, which validates it. */
const BY_HAND: ReadonlySet<PaymentMeans> = new Set(['CHEQUE', 'CASH']);

export interface MembershipServices {
  db: Database;
  mailer: Mailer;
  log: FastifyBaseLogger;
  /** The address of the site, for the links of the e-mails. */
  siteUrl: string;
}

export interface NewMembership {
  familyId: string;
  firstYear: number;
  /** Today when left out. */
  joinedAt?: string | undefined;
  paymentMeans: PaymentMeans;
  rate?: string | null | undefined;
  /** The fee of the year when left out. */
  feeCents?: number | undefined;
  donationCents?: number | undefined;
  payerEmail?: string | null | undefined;
  comment?: string | null | undefined;
  /** A cheque or cash already in hand. */
  paymentReceived?: boolean | undefined;
}

/** What NocoDB knew of a membership: written by a migration only. */
export interface MembershipHistory {
  origin?: MembershipOrigin | undefined;
  helloAssoRef?: string | undefined;
  status?: MembershipStatus | undefined;
  paymentReceivedAt?: string | undefined;
}

export const HISTORY_FIELDS = ['origin', 'helloAssoRef', 'status', 'paymentReceivedAt'] as const satisfies (keyof MembershipHistory)[];

export interface MembershipChange {
  status?: MembershipStatus;
  comment?: string | null;
}

async function findYear(tx: Transaction, firstYear: number) {
  const year = await tx.schoolYear.findUnique({ where: { firstYear } });
  if (!year) throw new ApiError(400, 'unknown_year', 'This school year does not exist');
  return year;
}

async function findMembership(tx: Transaction, id: string) {
  const membership = await tx.membership.findUnique({ where: { id } });
  if (!membership) throw new ApiError(404, 'not_found', 'Membership not found');
  return membership;
}

/**
 * A membership typed by hand: a cheque or cash waits to be received unless it is in hand. One
 * brought by a migration keeps its history, and mails nobody: its doubles are on the dashboard.
 */
export async function createMembership(
  services: MembershipServices,
  author: AuditAuthor,
  input: NewMembership,
  migrated?: MembershipHistory,
) {
  const created = await writeFamilies(services.db, author, async (tx, audit, _isAdmin, accountId) => {
    if ((await tx.family.count({ where: { id: input.familyId } })) === 0) {
      throw new ApiError(400, 'unknown_family', 'This family does not exist');
    }
    const year = await findYear(tx, input.firstYear);
    if (migrated?.helloAssoRef && (await tx.membership.count({ where: { helloAssoRef: migrated.helloAssoRef } })) > 0) {
      throw new ApiError(409, 'helloasso_ref_taken', 'A membership already holds this HelloAsso reference');
    }
    const isPaid =
      !BY_HAND.has(input.paymentMeans) || input.paymentReceived === true || Boolean(migrated?.paymentReceivedAt);
    const now = new Date();
    const received = migrated?.paymentReceivedAt
      ? { paymentReceivedAt: new Date(migrated.paymentReceivedAt) }
      : BY_HAND.has(input.paymentMeans) && isPaid && { paymentReceivedAt: now, paymentReceivedById: accountId };
    const membership = await tx.membership.create({
      data: {
        familyId: input.familyId,
        schoolYearId: year.id,
        joinedAt: input.joinedAt ? new Date(input.joinedAt) : now,
        status: migrated?.status ?? (isPaid ? 'VALIDATED' : 'PENDING'),
        paymentMeans: input.paymentMeans,
        rate: input.rate ?? null,
        feeCents: input.feeCents ?? year.feeCents ?? 0,
        donationCents: input.donationCents ?? 0,
        ...received,
        payerEmail: input.payerEmail?.toLowerCase() ?? null,
        origin: migrated?.origin ?? 'MANUAL',
        helloAssoRef: migrated?.helloAssoRef ?? null,
        comment: input.comment ?? null,
        // As if the administrators had been told: a double of the past is shown, not mailed.
        ...(migrated && { doubleMailedAt: now }),
      },
    });
    await audit.record({
      action: 'CREATE',
      objectType: 'MEMBERSHIP',
      objectId: membership.id,
      summary: migrated ? 'Adhésion reprise de l’ancien outil' : 'Adhésion saisie à la main',
    });
    return membership;
  });
  if (!migrated) await notifyDouble(services, created.familyId, created.schoolYearId);
  return created;
}

/** A cheque or cash handed over: the membership waiting for it is validated. */
export function markPaymentReceived(db: Database, author: AuditAuthor, id: string) {
  return writeFamilies(db, author, async (tx, audit, _isAdmin, accountId) => {
    const membership = await findMembership(tx, id);
    if (!BY_HAND.has(membership.paymentMeans)) {
      throw new ApiError(409, 'paid_online', 'A card payment is received by HelloAsso');
    }
    if (membership.paymentReceivedAt) throw new ApiError(409, 'already_received', 'This payment is already received');
    if (!NOT_UNDONE.includes(membership.status)) {
      throw new ApiError(409, 'undone', 'This membership was cancelled or refunded');
    }
    const updated = await tx.membership.update({
      where: { id },
      data: { paymentReceivedAt: new Date(), paymentReceivedById: accountId, status: 'VALIDATED' },
    });
    const changes: { field: string }[] = [{ field: FIELDS.paymentReceivedAt }];
    if (membership.status !== 'VALIDATED') changes.push({ field: FIELDS.status });
    await audit.record({
      action: 'UPDATE',
      objectType: 'MEMBERSHIP',
      objectId: id,
      summary: 'Règlement reçu : adhésion validée',
      changes,
    });
    return updated;
  });
}

/** Cancels, refunds or restores a membership, or changes its comment. */
export async function updateMembership(
  services: MembershipServices,
  author: AuditAuthor,
  id: string,
  input: MembershipChange,
) {
  const updated = await writeFamilies(services.db, author, async (tx, audit) => {
    const before = await findMembership(tx, id);
    const changed = (Object.keys(input) as (keyof MembershipChange)[]).filter(
      (field) => input[field] !== undefined && input[field] !== before[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    if (input.status === 'VALIDATED' && BY_HAND.has(before.paymentMeans) && !before.paymentReceivedAt) {
      throw new ApiError(409, 'payment_not_received', 'Mark the payment received: it validates the membership');
    }
    const membership = await tx.membership.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'MEMBERSHIP',
      objectId: id,
      summary: `Adhésion modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map((field) => ({ field: FIELDS[field] })),
    });
    return membership;
  });
  await notifyDouble(services, updated.familyId, updated.schoolYearId);
  return updated;
}

/** Only a membership typed by hand goes: the others are cancelled or refunded, and stay. */
export function deleteMembership(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeFamilies(db, author, async (tx, audit) => {
    const membership = await findMembership(tx, id);
    if (membership.origin !== 'MANUAL') {
      throw new ApiError(409, 'not_manual', 'Only a membership typed by hand may be deleted: cancel it instead');
    }
    await tx.membership.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'MEMBERSHIP', objectId: id, summary: 'Adhésion supprimée' });
  });
}

/**
 * Mails the active administrators once when a family holds several memberships for one year. A
 * failed delivery is tried again at the next change of that family's memberships.
 */
export async function notifyDouble(
  { db, mailer, log, siteUrl }: MembershipServices,
  familyId: string,
  schoolYearId: string,
): Promise<void> {
  const group = await db.membership.findMany({
    where: { familyId, schoolYearId, status: { in: [...NOT_UNDONE] } },
    select: { id: true, doubleMailedAt: true, schoolYear: { select: { firstYear: true } } },
  });
  const unmarked = group.filter((membership) => membership.doubleMailedAt === null).map(({ id }) => id);
  if (group.length < 2 || unmarked.length === 0) return;

  const wasMailed = unmarked.length < group.length;
  if (!wasMailed) {
    const admins = await db.user.findMany({
      where: { role: 'ADMIN', disabledAt: null },
      select: { email: true },
    });
    if (admins.length === 0) return;
    try {
      await mailer.send(
        doubleMembershipEmail({
          to: admins.map(({ email }) => email),
          firstYear: group[0]?.schoolYear.firstYear ?? 0,
          count: group.length,
          link: `${siteUrl}/admin/familles/${encodeURIComponent(familyId)}`,
        }),
      );
    } catch (error) {
      log.warn({ mailError: describeMailError(error), familyId }, 'Double membership not mailed');
      return;
    }
  }
  await writeWithAudit(db, SYSTEM, async (tx, audit) => {
    // Bookkeeping of the delivery: the memberships are already in the log.
    await tx.membership.updateMany({ where: { id: { in: unmarked } }, data: { doubleMailedAt: new Date() } });
    audit.nothingToRecord();
  });
}

// ---------------------------------------------------------------------------------------------
// Reads.
// ---------------------------------------------------------------------------------------------

export const MEMBERSHIP_FILTERS = ['all', 'validated', 'pending', 'to-receive', 'doubles', 'other-schools'] as const;
export type MembershipFilter = (typeof MEMBERSHIP_FILTERS)[number];

/** A child whose school was typed by hand: to choose in the list. */
const OTHER_SCHOOL = { schoolId: null, otherSchool: { not: null } } as const satisfies Prisma.ChildWhereInput;

const TO_RECEIVE = {
  status: 'PENDING',
  paymentMeans: { in: [...BY_HAND] },
  paymentReceivedAt: null,
} as const satisfies Prisma.MembershipWhereInput;

/** The families holding several memberships of the year. */
async function doubleFamilies(db: Database, firstYear: number): Promise<string[]> {
  const groups = await db.membership.groupBy({
    by: ['familyId'],
    where: { schoolYear: { firstYear }, status: { in: [...NOT_UNDONE] } },
    _count: { _all: true },
    having: { familyId: { _count: { gt: 1 } } },
  });
  return groups.map(({ familyId }) => familyId);
}

async function whereOf(db: Database, firstYear: number, filter: MembershipFilter): Promise<Prisma.MembershipWhereInput> {
  const year = { schoolYear: { firstYear } };
  switch (filter) {
    case 'validated':
      return { ...year, status: 'VALIDATED' };
    case 'pending':
      return { ...year, status: 'PENDING' };
    case 'to-receive':
      return { ...year, ...TO_RECEIVE };
    case 'doubles':
      return { ...year, status: { in: [...NOT_UNDONE] }, familyId: { in: await doubleFamilies(db, firstYear) } };
    case 'other-schools':
      return { ...year, status: { in: [...NOT_UNDONE] }, family: { children: { some: OTHER_SCHOOL } } };
    default:
      return year;
  }
}

/** The year's figures, for the header of the list and the dashboard. */
export async function yearSummary(db: Database, firstYear: number) {
  const year = { schoolYear: { firstYear } };
  const [schoolYear, validated, pending, toReceive, doubles, otherSchools] = await Promise.all([
    db.schoolYear.findUnique({ where: { firstYear }, select: { feeCents: true } }),
    db.membership.count({ where: { ...year, status: 'VALIDATED' } }),
    db.membership.count({ where: { ...year, status: 'PENDING' } }),
    db.membership.count({ where: { ...year, ...TO_RECEIVE } }),
    doubleFamilies(db, firstYear),
    db.family.count({
      where: { memberships: { some: { ...year, status: { in: [...NOT_UNDONE] } } }, children: { some: OTHER_SCHOOL } },
    }),
  ]);
  return {
    firstYear,
    exists: schoolYear !== null,
    feeCents: schoolYear?.feeCents ?? null,
    validated,
    pending,
    toReceive,
    doubles: doubles.length,
    otherSchools,
  };
}

export const MEMBERSHIP_DETAIL = {
  id: true,
  joinedAt: true,
  helloAssoRef: true,
  status: true,
  paymentMeans: true,
  rate: true,
  feeCents: true,
  donationCents: true,
  paymentReceivedAt: true,
  paymentReceivedBy: { select: { id: true, name: true } },
  payerEmail: true,
  origin: true,
  comment: true,
  createdAt: true,
  family: { select: { id: true, name: true } },
  schoolYear: { select: { firstYear: true } },
} as const satisfies Prisma.MembershipSelect;

export async function listMemberships(
  db: Database,
  firstYear: number,
  filter: MembershipFilter,
  window: { skip: number; take: number },
) {
  const where = await whereOf(db, firstYear, filter);
  const [items, total, doubles] = await Promise.all([
    db.membership.findMany({ where, orderBy: [{ joinedAt: 'desc' }, { id: 'asc' }], ...window, select: MEMBERSHIP_DETAIL }),
    db.membership.count({ where }),
    doubleFamilies(db, firstYear),
  ]);
  const isDouble = new Set(doubles);
  return {
    items: items.map((membership) => ({
      ...membership,
      isDouble: NOT_UNDONE.includes(membership.status) && isDouble.has(membership.family.id),
    })),
    total,
  };
}

export async function readMembership(db: Database, id: string) {
  const membership = await db.membership.findUnique({ where: { id }, select: MEMBERSHIP_DETAIL });
  if (!membership) throw new ApiError(404, 'not_found', 'Membership not found');
  const others = await db.membership.count({
    where: {
      id: { not: id },
      family: { id: membership.family.id },
      schoolYear: { firstYear: membership.schoolYear.firstYear },
      status: { in: [...NOT_UNDONE] },
    },
  });
  return { ...membership, isDouble: NOT_UNDONE.includes(membership.status) && others > 0 };
}

/** A family's memberships, newest first, with what they make of it today. */
export function standingOf(memberships: { status: MembershipStatus; schoolYear: { firstYear: number } }[], now = new Date()) {
  const years = memberships.filter(({ status }) => COUNTED.includes(status)).map(({ schoolYear }) => schoolYear.firstYear);
  return { quality: memberQuality(years, now), path: familyPath(years, membershipFirstYear(now)) };
}

/**
 * The families of the year before `firstYear` that have not joined it, a cheque waiting counting as
 * joined. Until 30 September they are to renew; afterwards they did not rejoin.
 */
export async function reminders(db: Database, firstYear: number, window: { skip: number; take: number }, now = new Date()) {
  const where: Prisma.FamilyWhereInput = {
    memberships: {
      some: { schoolYear: { firstYear: firstYear - 1 }, status: { in: [...COUNTED] } },
      none: { schoolYear: { firstYear }, status: { in: [...NOT_UNDONE] } },
    },
  };
  const [families, total] = await Promise.all([
    db.family.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      ...window,
      select: {
        id: true,
        name: true,
        guardians: {
          orderBy: { rank: 'asc' },
          select: { id: true, firstName: true, lastName: true, email: true, phone: true },
        },
      },
    }),
    db.family.count({ where }),
  ]);
  return { items: families, total, period: isRenewalOpen(firstYear, now) ? 'TO_RENEW' : 'NOT_REJOINED' } as const;
}
