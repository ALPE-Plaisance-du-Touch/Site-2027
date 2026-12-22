import { writeWithAudit, type AuditAuthor, type AuditRecorder, type Transaction } from '../audit/audit.js';
import { stillActingAccount } from '../auth/access.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { CareersForumStatus, Prisma, SchoolLevel } from '../generated/prisma/client.js';
import { PEOPLE_LOCK } from '../reference/guardians.js';
import { currentFirstYear, labelOfYear, membershipFirstYear } from '../reference/school-years.js';
import { readSettings } from '../settings/settings.js';
import { PERSON_FIELDS, RANKS } from './families.js';
import { COUNTED, NOT_UNDONE, memberQuality } from './member-quality.js';
import { storedPhone } from './normalize.js';

/**
 * « Ma famille »: a parent reads and corrects their own family's record, signed in by a link sent
 * to the address of the record. Changes apply at once and are logged by field, never by value.
 */

/** As long as the retention keeps them: three years after the last year joined, or the creation. */
const YEARS_KEPT = 3;

function keptFamily(now: Date): Prisma.FamilyWhereInput {
  const created = new Date(now);
  created.setUTCFullYear(created.getUTCFullYear() - YEARS_KEPT);
  return {
    OR: [
      { memberships: { some: { schoolYear: { firstYear: { gte: currentFirstYear(now) - YEARS_KEPT } } } } },
      { memberships: { none: {} }, createdAt: { gte: created } },
    ],
  };
}

/**
 * The parent an address belongs to, in a family the site still keeps; null for any other address.
 * Several records with one address: the family that joined last, parent 1 first.
 */
export async function keptParentOf(db: Pick<Database, 'guardian'>, email: string, now = new Date()) {
  const parents = await db.guardian.findMany({
    where: { email: { equals: email.trim(), mode: 'insensitive' }, family: keptFamily(now) },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      rank: true,
      emailUnverified: true,
      account: { select: { id: true } },
      family: { select: { memberships: { select: { joinedAt: true } } } },
    },
  });
  const lastJoined = (parent: (typeof parents)[number]) =>
    Math.max(0, ...(parent.family?.memberships.map(({ joinedAt }) => joinedAt.getTime()) ?? []));
  // An address typed by another family's parent yields to the same address held elsewhere.
  parents.sort(
    (a, b) =>
      Number(a.emailUnverified) - Number(b.emailUnverified) ||
      lastJoined(b) - lastJoined(a) ||
      (a.rank ?? '').localeCompare(b.rank ?? ''),
  );
  return parents[0] ?? null;
}

// ---------------------------------------------------------------------------------------------
// Reading.
// ---------------------------------------------------------------------------------------------

/** The end of the period the family is kept: 31 August three years after its last year joined. */
function keptUntil(years: number[], createdAt: Date): string {
  if (years.length === 0) {
    const until = new Date(createdAt);
    until.setUTCFullYear(until.getUTCFullYear() + YEARS_KEPT);
    return until.toISOString().slice(0, 10);
  }
  return `${Math.max(...years) + 1 + YEARS_KEPT}-08-31`;
}

/** What a parent sees of their family: never an amount, never an internal note. */
export async function readMyFamily(db: Database, familyId: string, now = new Date()) {
  const family = await db.family.findUnique({
    where: { id: familyId },
    select: {
      id: true,
      name: true,
      createdAt: true,
      guardians: {
        orderBy: { rank: 'asc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          occupation: true,
          careersForum: true,
          rank: true,
          account: { select: { id: true } },
        },
      },
      children: {
        orderBy: { rank: 'asc' },
        select: { id: true, rank: true, otherSchool: true, level: true, school: { select: { id: true, shortName: true } } },
      },
      memberships: { select: { status: true, schoolYear: { select: { firstYear: true } } } },
    },
  });
  if (!family) throw new ApiError(404, 'not_found', 'Family not found');
  const counted = family.memberships.filter(({ status }) => COUNTED.includes(status)).map(({ schoolYear }) => schoolYear.firstYear);
  const joining = membershipFirstYear(now);
  const ofYear = family.memberships.filter(({ schoolYear, status }) => schoolYear.firstYear === joining && NOT_UNDONE.includes(status));
  const quality = memberQuality(counted, now);
  const { membersChannelUrl } = await readSettings(db);
  return {
    id: family.id,
    name: family.name,
    membership: {
      schoolYear: labelOfYear(joining),
      quality,
      /** Joined for the year families join today: validated, or a payment waiting. */
      state: ofYear.some(({ status }) => status === 'VALIDATED') ? 'VALIDATED' : ofYear.length > 0 ? 'PENDING' : 'NONE',
    },
    guardians: family.guardians.map(({ account, rank, ...guardian }) => ({ ...guardian, rank: rank ?? 'FIRST', isLinkedToAccount: account !== null })),
    children: family.children,
    membersChannelUrl: quality === 'NON_MEMBER' ? null : membersChannelUrl,
    keptUntil: keptUntil(counted, family.createdAt),
  };
}

// ---------------------------------------------------------------------------------------------
// Writing.
// ---------------------------------------------------------------------------------------------

/** One at a time with every write on people; the author must still be a parent of this family. */
function writeMyFamily<Result>(
  db: Database,
  author: AuditAuthor,
  familyId: string,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PEOPLE_LOCK}::bigint)`;
    const account = await stillActingAccount(tx, author);
    if (!account || account.familyId !== familyId) throw new ApiError(403, 'forbidden', 'Not allowed for this account');
    return write(tx, audit);
  });
}

export interface ParentChange {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  occupation?: string | null;
  careersForum?: CareersForumStatus | null;
}

/** A parent of the family changes a parent's details; an address that signs in stays as it is. */
export function updateMyParent(db: Database, author: AuditAuthor, familyId: string, guardianId: string, input: ParentChange) {
  return writeMyFamily(db, author, familyId, async (tx, audit) => {
    const parent = await tx.guardian.findFirst({ where: { id: guardianId, familyId }, include: { account: { select: { id: true } } } });
    if (!parent) throw new ApiError(404, 'not_found', 'Parent not found');
    if (input.email !== undefined && parent.account && (input.email ?? '').toLowerCase() !== (parent.email ?? '').toLowerCase()) {
      throw new ApiError(409, 'signs_in', 'This address signs in: ask the association to change it');
    }
    let phone: string | null | undefined;
    if (input.phone !== undefined) {
      phone = input.phone ? storedPhone(input.phone) : null;
      if (input.phone && !phone) throw new ApiError(400, 'invalid_phone', 'This is not a phone number');
    }
    const data = {
      ...input,
      ...(input.email !== undefined && { email: input.email ? input.email.toLowerCase() : null }),
      ...(phone !== undefined && { phone }),
    };
    const newAddress = data.email !== undefined && data.email !== parent.email;
    const changed = (Object.keys(PERSON_FIELDS) as (keyof typeof PERSON_FIELDS)[]).filter(
      (field) => field in data && data[field as keyof typeof data] !== undefined && data[field as keyof typeof data] !== parent[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return;
    }
    // Its owner has not shown they hold a new address yet.
    await tx.guardian.update({ where: { id: guardianId }, data: { ...data, ...(newAddress && { emailUnverified: Boolean(data.email) }) } });
    await audit.record({
      action: 'UPDATE',
      objectType: 'GUARDIAN',
      objectId: guardianId,
      summary: `Fiche modifiée depuis « Ma famille » : ${changed.map((field) => PERSON_FIELDS[field]).join(', ')}`,
      changes: changed.map((field) => ({ field: PERSON_FIELDS[field] })),
    });
  });
}

/** Parent 2, added by parent 1 while there is room. */
export function addMyParent(db: Database, author: AuditAuthor, familyId: string, input: Required<Pick<ParentChange, 'firstName' | 'lastName'>> & ParentChange) {
  return writeMyFamily(db, author, familyId, async (tx, audit) => {
    const ranks = (await tx.guardian.findMany({ where: { familyId }, select: { rank: true } })).map(({ rank }) => rank);
    const rank = RANKS.find((each) => !ranks.includes(each));
    if (!rank) throw new ApiError(409, 'family_full', 'A family has two parents at most');
    const phone = input.phone ? storedPhone(input.phone) : null;
    if (input.phone && !phone) throw new ApiError(400, 'invalid_phone', 'This is not a phone number');
    const created = await tx.guardian.create({
      data: { ...input, email: input.email ? input.email.toLowerCase() : null, emailUnverified: Boolean(input.email), phone, familyId, rank },
    });
    await audit.record({ action: 'CREATE', objectType: 'GUARDIAN', objectId: created.id, summary: 'Parent ajouté depuis « Ma famille »' });
  });
}

export interface ChildChange {
  schoolId?: string | null;
  otherSchool?: string | null;
  level?: SchoolLevel | null;
}

async function checkSchool(tx: Transaction, input: ChildChange) {
  if (input.schoolId && (await tx.school.count({ where: { id: input.schoolId, active: true } })) === 0) {
    throw new ApiError(400, 'unknown_school', 'Choose a school of the list, or type its name');
  }
  if (input.schoolId === null && !input.otherSchool) throw new ApiError(400, 'school_required', 'Choose a school, or type its name');
}

export function addMyChild(db: Database, author: AuditAuthor, familyId: string, input: ChildChange) {
  return writeMyFamily(db, author, familyId, async (tx, audit) => {
    if (!input.schoolId && !input.otherSchool) throw new ApiError(400, 'school_required', 'Choose a school, or type its name');
    await checkSchool(tx, input);
    const rank = (await tx.child.count({ where: { familyId } })) + 1;
    await tx.child.create({
      data: { familyId, rank, schoolId: input.schoolId ?? null, otherSchool: input.schoolId ? null : (input.otherSchool ?? null), level: input.level ?? null },
    });
    await audit.record({ action: 'CREATE', objectType: 'FAMILY', objectId: familyId, summary: `Enfant ${rank} ajouté depuis « Ma famille »` });
  });
}

export function updateMyChild(db: Database, author: AuditAuthor, familyId: string, childId: string, input: ChildChange) {
  return writeMyFamily(db, author, familyId, async (tx, audit) => {
    const child = await tx.child.findFirst({ where: { id: childId, familyId } });
    if (!child) throw new ApiError(404, 'not_found', 'Child not found');
    await checkSchool(tx, input);
    const data = {
      ...(input.schoolId !== undefined && { schoolId: input.schoolId, ...(input.schoolId && { otherSchool: null }) }),
      ...(input.otherSchool !== undefined && !input.schoolId && { otherSchool: input.otherSchool }),
      ...(input.level !== undefined && { level: input.level }),
    };
    const fields = [
      ...('schoolId' in data || 'otherSchool' in data ? ['établissement'] : []),
      ...('level' in data && data.level !== child.level ? ['niveau'] : []),
    ];
    const isSame = (data.schoolId ?? child.schoolId) === child.schoolId && (data.otherSchool ?? child.otherSchool) === child.otherSchool && (data.level ?? child.level) === child.level;
    if (isSame) {
      audit.nothingToRecord();
      return;
    }
    await tx.child.update({ where: { id: childId }, data });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: `Enfant ${child.rank} modifié depuis « Ma famille » : ${fields.join(', ')}`,
      changes: fields.map((field) => ({ field })),
    });
  });
}

export function removeMyChild(db: Database, author: AuditAuthor, familyId: string, childId: string) {
  return writeMyFamily(db, author, familyId, async (tx, audit) => {
    const child = await tx.child.findFirst({ where: { id: childId, familyId } });
    if (!child) throw new ApiError(404, 'not_found', 'Child not found');
    await tx.child.delete({ where: { id: childId } });
    await tx.child.updateMany({ where: { familyId, rank: { gt: child.rank } }, data: { rank: { decrement: 1 } } });
    await audit.record({ action: 'DELETE', objectType: 'FAMILY', objectId: familyId, summary: `Enfant ${child.rank} retiré depuis « Ma famille »` });
  });
}

/** The other parent of the family, to invite: they need an address of their own. */
export async function parentToInvite(db: Database, familyId: string, guardianId: string): Promise<string> {
  const parent = await db.guardian.findFirst({ where: { id: guardianId, familyId }, select: { email: true } });
  if (!parent) throw new ApiError(404, 'not_found', 'Parent not found');
  if (!parent.email) throw new ApiError(409, 'no_address', 'This parent has no address to invite');
  return parent.email;
}
