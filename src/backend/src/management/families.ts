import {
  writeWithAudit,
  type AuditAuthor,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import { requireStillAllowed } from '../auth/access.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type {
  CareersForumStatus,
  Child,
  GuardianRank,
  Prisma,
  SchoolLevel,
} from '../generated/prisma/client.js';
import { PEOPLE_LOCK, refuseIfLinked } from '../reference/guardians.js';
import { phoneKey, storedPhone } from './normalize.js';

/** Who manages families: the bureau, and the treasury of the year. */
export const FAMILY_MANAGERS = ['BUREAU', 'TREASURY'] as const;

export const RANKS: GuardianRank[] = ['FIRST', 'SECOND'];

/** How the audit log names each field of a family's records. Values never go there. */
export const FAMILY_FIELDS = { name: 'nom du foyer', notes: 'notes' } as const;
export const PERSON_FIELDS = {
  firstName: 'prénom',
  lastName: 'nom',
  email: 'adresse e-mail',
  phone: 'téléphone',
  occupation: 'métier',
  careersForum: 'suivi du forum des métiers',
} as const;
const CHILD_FIELDS = { schoolId: 'établissement', otherSchool: 'établissement', level: 'niveau' } as const;

/** What the identity of a person is made of: an account linked to them protects it. */
export const IDENTITY: ReadonlySet<string> = new Set(['firstName', 'lastName', 'email']);

export interface FamilyInput {
  name: string;
  notes?: string | null;
}

export interface PersonInput {
  firstName: string;
  lastName: string;
  email?: string | null;
  /** As typed: stored normalised. */
  phone?: string | null;
  occupation?: string | null;
  careersForum?: CareersForumStatus | null;
}

export interface ChildInput {
  schoolId?: string | null | undefined;
  otherSchool?: string | null | undefined;
  level?: SchoolLevel | null | undefined;
}

/**
 * A write on families, one at a time with mandates and guardians: they share people. The right of
 * the author is checked again under the lock; the account acting is a token's owner.
 */
export function writeFamilies<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder, isAdmin: boolean, accountId: string | null) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PEOPLE_LOCK}::bigint)`;
    const { isAdmin, accountId } = await requireStillAllowed(tx, author, FAMILY_MANAGERS);
    return write(tx, audit, isAdmin, accountId);
  });
}

const invalidPhone = () => new ApiError(400, 'invalid_phone', 'This is not a phone number');

/** A phone as stored, null when cleared; a value that is not a phone is refused. */
function phoneOf(typed: string | null | undefined): string | null | undefined {
  if (typed === undefined) return undefined;
  if (typed === null || typed.trim() === '') return null;
  const stored = storedPhone(typed);
  if (!stored) throw invalidPhone();
  return stored;
}

/** A person as stored: the address in lower case, the phone normalised. */
export function personData(input: Partial<PersonInput>): Prisma.GuardianUncheckedUpdateInput {
  const phone = phoneOf(input.phone);
  return {
    ...input,
    ...(input.email && { email: input.email.toLowerCase() }),
    ...(phone !== undefined && { phone }),
  };
}

async function findFamily(tx: Transaction, id: string) {
  const family = await tx.family.findUnique({
    where: { id },
    include: { guardians: { select: { id: true, rank: true } } },
  });
  if (!family) throw new ApiError(404, 'not_found', 'Family not found');
  return family;
}

async function refuseUnknownSchool(tx: Transaction, schoolId: string | null | undefined) {
  if (schoolId && (await tx.school.count({ where: { id: schoolId } })) === 0) {
    throw new ApiError(400, 'unknown_school', 'Choose a school of the list, or type its name');
  }
}

export const changedFields = <Fields extends Record<string, string>>(
  fields: Fields,
  before: Record<string, unknown>,
  input: Record<string, unknown>,
) =>
  (Object.keys(fields) as (keyof Fields & string)[]).filter(
    (field) => field in input && input[field] !== undefined && input[field] !== before[field],
  );

/** The field names a change touched, once each, as the log reads them. */
export const namesOf = (fields: Record<string, string>, changed: string[]) =>
  [...new Set(changed.map((field) => fields[field]))].join(', ');

// ---------------------------------------------------------------------------------------------
// Families.
// ---------------------------------------------------------------------------------------------

export function createFamily(
  db: Database,
  author: AuditAuthor,
  input: FamilyInput,
  parent?: PersonInput,
) {
  return writeFamilies(db, author, async (tx, audit) => {
    const family = await tx.family.create({ data: { name: input.name, notes: input.notes ?? null } });
    await audit.record({ action: 'CREATE', objectType: 'FAMILY', objectId: family.id, summary: 'Famille créée' });
    if (parent) {
      const guardian = await tx.guardian.create({
        data: { ...(personData(parent) as Prisma.GuardianUncheckedCreateInput), familyId: family.id, rank: 'FIRST' },
      });
      await audit.record({
        action: 'CREATE',
        objectType: 'GUARDIAN',
        objectId: guardian.id,
        summary: 'Parent 1 créé dans une famille',
      });
    }
    return family;
  });
}

export function updateFamily(db: Database, author: AuditAuthor, id: string, input: Partial<FamilyInput>) {
  return writeFamilies(db, author, async (tx, audit) => {
    const before = await findFamily(tx, id);
    const changed = changedFields(FAMILY_FIELDS, before, input);
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const family = await tx.family.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: id,
      summary: `Famille modifiée : ${namesOf(FAMILY_FIELDS, changed)}`,
      changes: changed.map((field) => ({ field })),
    });
    return family;
  });
}

/**
 * Its children go with it; its parents stay, without a family, with their mandates. A family that
 * joined is kept: its memberships are the association's accounts.
 */
export function deleteFamily(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeFamilies(db, author, async (tx, audit) => {
    await findFamily(tx, id);
    if ((await tx.membership.count({ where: { familyId: id } })) > 0) {
      throw new ApiError(409, 'has_memberships', 'A family with memberships is kept');
    }
    await tx.guardian.updateMany({ where: { familyId: id }, data: { familyId: null, rank: null } });
    await tx.family.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'FAMILY', objectId: id, summary: 'Famille supprimée' });
  });
}

// ---------------------------------------------------------------------------------------------
// Parents.
// ---------------------------------------------------------------------------------------------

/** A parent added to a family: a person already known, or a new one. Two at most. */
export function addParent(
  db: Database,
  author: AuditAuthor,
  familyId: string,
  parent: { guardianId: string } | PersonInput,
) {
  return writeFamilies(db, author, async (tx, audit) => {
    const family = await findFamily(tx, familyId);
    const rank = RANKS.find((each) => !family.guardians.some((guardian) => guardian.rank === each));
    if (!rank) throw new ApiError(409, 'family_full', 'A family has two parents at most');

    if ('guardianId' in parent) {
      const known = await tx.guardian.findUnique({ where: { id: parent.guardianId }, select: { familyId: true } });
      if (!known) throw new ApiError(404, 'not_found', 'Guardian not found');
      if (known.familyId) throw new ApiError(409, 'in_another_family', 'This person already belongs to a family');
      const guardian = await tx.guardian.update({ where: { id: parent.guardianId }, data: { familyId, rank } });
      await audit.record({
        action: 'UPDATE',
        objectType: 'FAMILY',
        objectId: familyId,
        summary: 'Parent ajouté à la famille',
        changes: [{ field: 'guardian', to: guardian.id }],
      });
      return guardian;
    }
    const guardian = await tx.guardian.create({
      data: { ...(personData(parent) as Prisma.GuardianUncheckedCreateInput), familyId, rank },
    });
    await audit.record({
      action: 'CREATE',
      objectType: 'GUARDIAN',
      objectId: guardian.id,
      summary: 'Parent créé dans une famille',
    });
    return guardian;
  });
}

async function findParent(tx: Transaction, familyId: string, guardianId: string) {
  const guardian = await tx.guardian.findFirst({ where: { id: guardianId, familyId } });
  if (!guardian) throw new ApiError(404, 'not_found', 'Parent not found in this family');
  return guardian;
}

export function updateParent(
  db: Database,
  author: AuditAuthor,
  familyId: string,
  guardianId: string,
  input: Partial<PersonInput>,
) {
  return writeFamilies(db, author, async (tx, audit, isAdmin) => {
    const before = await findParent(tx, familyId, guardianId);
    const data = personData(input);
    const changed = changedFields(PERSON_FIELDS, before, data as Record<string, unknown>);
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    // A person linked to an account keeps their identity unless an administrator changes it.
    if (!isAdmin && changed.some((field) => IDENTITY.has(field))) await refuseIfLinked(tx, guardianId);
    // An address set by the association is no longer one a family typed for its parent 2.
    const guardian = await tx.guardian.update({
      where: { id: guardianId },
      data: { ...data, ...(changed.includes('email') && { emailUnverified: false }) },
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'GUARDIAN',
      objectId: guardianId,
      summary: `Personne modifiée : ${namesOf(PERSON_FIELDS, changed)}`,
      changes: changed.map((field) => ({ field })),
    });
    return guardian;
  });
}

/** The person stays known, without a family; the other parent becomes parent 1. */
export function removeParent(db: Database, author: AuditAuthor, familyId: string, guardianId: string) {
  return writeFamilies(db, author, async (tx, audit) => {
    await findParent(tx, familyId, guardianId);
    await tx.guardian.update({ where: { id: guardianId }, data: { familyId: null, rank: null } });
    await tx.guardian.updateMany({ where: { familyId, rank: 'SECOND' }, data: { rank: 'FIRST' } });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: 'Parent retiré de la famille',
      changes: [{ field: 'guardian', from: guardianId }],
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Children.
// ---------------------------------------------------------------------------------------------

/** A school of the list or one typed in full, never both. */
function childData(input: ChildInput): ChildInput {
  const otherSchool = input.otherSchool?.trim() || null;
  if (input.schoolId === undefined && input.otherSchool === undefined) return input;
  if (!input.schoolId && !otherSchool) {
    throw new ApiError(400, 'school_required', 'Choose a school of the list, or type its name');
  }
  return { ...input, schoolId: input.schoolId || null, otherSchool: input.schoolId ? null : otherSchool };
}

export function addChild(db: Database, author: AuditAuthor, familyId: string, input: ChildInput): Promise<Child> {
  return writeFamilies(db, author, async (tx, audit) => {
    await findFamily(tx, familyId);
    const data = childData({ schoolId: input.schoolId ?? null, otherSchool: input.otherSchool ?? null, level: input.level });
    await refuseUnknownSchool(tx, data.schoolId);
    const last = await tx.child.aggregate({ where: { familyId }, _max: { rank: true } });
    const child = await tx.child.create({
      data: {
        familyId,
        rank: (last._max.rank ?? 0) + 1,
        schoolId: data.schoolId ?? null,
        otherSchool: data.otherSchool ?? null,
        level: data.level ?? null,
      },
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: `Enfant ${child.rank} ajouté`,
      changes: [{ field: 'child', to: child.id }],
    });
    return child;
  });
}

async function findChild(tx: Transaction, familyId: string, childId: string) {
  const child = await tx.child.findFirst({ where: { id: childId, familyId } });
  if (!child) throw new ApiError(404, 'not_found', 'Child not found in this family');
  return child;
}

export function updateChild(
  db: Database,
  author: AuditAuthor,
  familyId: string,
  childId: string,
  input: ChildInput,
): Promise<Child> {
  return writeFamilies(db, author, async (tx, audit) => {
    const before = await findChild(tx, familyId, childId);
    const data = childData(input);
    await refuseUnknownSchool(tx, data.schoolId);
    const changed = changedFields(CHILD_FIELDS, before, data as Record<string, unknown>);
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const child = await tx.child.update({
      where: { id: childId },
      data: Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as Prisma.ChildUncheckedUpdateInput,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: `Enfant ${child.rank} modifié : ${namesOf(CHILD_FIELDS, changed)}`,
      changes: [...new Set(changed.map((field) => (field === 'otherSchool' ? 'schoolId' : field)))].map((field) => ({ field })),
    });
    return child;
  });
}

/** The children after it move up a rank: « enfant 3 » becomes « enfant 2 ». */
export function removeChild(db: Database, author: AuditAuthor, familyId: string, childId: string): Promise<void> {
  return writeFamilies(db, author, async (tx, audit) => {
    const child = await findChild(tx, familyId, childId);
    await tx.child.delete({ where: { id: childId } });
    const after = await tx.child.findMany({
      where: { familyId, rank: { gt: child.rank } },
      orderBy: { rank: 'asc' },
      select: { id: true, rank: true },
    });
    for (const { id, rank } of after) await tx.child.update({ where: { id }, data: { rank: rank - 1 } });
    await audit.record({
      action: 'UPDATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: `Enfant ${child.rank} retiré`,
      changes: [{ field: 'child', from: childId }],
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Reads.
// ---------------------------------------------------------------------------------------------

/**
 * Families whose name, or a parent's name, e-mail or phone, holds every word searched. A phone is
 * found whatever its writing.
 */
export function whereFamilySearch(search: string): Prisma.FamilyWhereInput {
  const phone = phoneKey(search);
  if (phone) return { guardians: { some: { phone: `+${phone}` } } };
  return {
    AND: search
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const matches = { contains: word, mode: 'insensitive' } as const;
        return {
          OR: [
            { name: matches },
            { guardians: { some: { OR: [{ firstName: matches }, { lastName: matches }, { email: matches }] } } },
          ],
        };
      }),
  };
}

export const FAMILY_DETAIL = {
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
      channelInvitedAt: true,
      rank: true,
      account: { select: { id: true } },
    },
  },
  children: {
    orderBy: { rank: 'asc' },
    select: {
      id: true,
      rank: true,
      otherSchool: true,
      level: true,
      school: { select: { id: true, shortName: true, type: true } },
    },
  },
  memberships: {
    orderBy: [{ joinedAt: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      joinedAt: true,
      status: true,
      paymentMeans: true,
      feeCents: true,
      donationCents: true,
      paymentReceivedAt: true,
      origin: true,
      schoolYear: { select: { firstYear: true } },
    },
  },
} as const satisfies Prisma.FamilyInclude;

export async function readFamily(db: Database, id: string) {
  const family = await db.family.findUnique({ where: { id }, include: FAMILY_DETAIL });
  if (!family) throw new ApiError(404, 'not_found', 'Family not found');
  return family;
}
