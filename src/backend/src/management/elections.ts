import { writeWithAudit, type AuditAuthor, type AuditRecorder, type Transaction } from '../audit/audit.js';
import { canAccess, stillActingAccount } from '../auth/access.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { CandidateRole, ElectionResult, NameFormat, Prisma, RepresentativesShown } from '../generated/prisma/client.js';
import { PEOPLE_LOCK } from '../reference/guardians.js';
import { currentFirstYear } from '../reference/school-years.js';
import { standingOf } from './memberships.js';

/** Who opens the elections: the bureau, every list; a head of list, its own. */
export const ELECTION_MANAGERS = ['BUREAU', 'HEAD_OF_LIST'] as const;
/** What sees every list. */
export const ALL_LISTS = ['BUREAU'] as const;

/** How the audit log names each field of a list. Values never go there. */
const LIST_FIELDS = {
  registered: 'inscrits',
  voters: 'votants',
  blankOrInvalid: 'blancs ou nuls',
  seats: 'sièges à pourvoir',
  seatsAlpe: 'sièges ALPE',
  seatsFcpe: 'sièges FCPE',
  seatsPeep: 'sièges PEEP',
  seatsOther: 'autres sièges',
  turnoutPercent: 'participation saisie',
  notes: 'notes',
  shown: 'publication',
  nameFormat: 'format des noms',
  contactEmails: 'adresses de contact',
} as const;
const CANDIDATE_FIELDS = {
  firstName: 'prénom',
  lastName: 'nom',
  role: 'rôle',
  result: 'résultat',
  guardianId: 'personne liée',
  notes: 'notes',
} as const;

export type ListInput = Partial<{
  registered: number | null;
  voters: number | null;
  blankOrInvalid: number | null;
  seats: number | null;
  seatsAlpe: number | null;
  seatsFcpe: number | null;
  seatsPeep: number | null;
  seatsOther: number | null;
  turnoutPercent: number | null;
  notes: string | null;
  shown: RepresentativesShown;
  nameFormat: NameFormat;
  contactEmails: string[];
}>;

export interface CandidateInput {
  firstName: string;
  lastName: string;
  role?: CandidateRole;
  result?: ElectionResult | null;
  guardianId?: string | null;
  notes?: string | null;
}

/**
 * A write on a list, one at a time with the people it may link. The author is read again: the
 * bureau acts on any school, a head of list on its own only. `write` learns whether the author
 * may appoint a head of list: the bureau only, since that right opens a school's messages.
 */
function writeElections<Result>(
  db: Database,
  author: AuditAuthor,
  schoolOf: (tx: Transaction) => Promise<string>,
  write: (tx: Transaction, audit: AuditRecorder, mayAppointHead: boolean) => Promise<Result>,
  bureauOnly = false,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PEOPLE_LOCK}::bigint)`;
    const schoolId = await schoolOf(tx);
    let mayAppointHead = true;
    if (author.type !== 'SYSTEM') {
      const account = await stillActingAccount(tx, author);
      mayAppointHead = account !== null && canAccess(account, ALL_LISTS);
      const isAllowed = mayAppointHead || (account !== null && !bureauOnly && account.headOfListSchoolIds.includes(schoolId));
      if (!isAllowed) throw new ApiError(403, 'forbidden', 'Not allowed for this account');
    }
    return write(tx, audit, mayAppointHead);
  });
}

/** A head of list names the other candidates, never a head: the bureau does. */
function refuseHeadAppointment(mayAppointHead: boolean, appoints: boolean): void {
  if (!mayAppointHead && appoints) throw new ApiError(403, 'head_by_bureau', 'Only the bureau appoints a head of list');
}

async function schoolOfList(tx: Transaction, id: string): Promise<string> {
  const list = await tx.electoralList.findUnique({ where: { id }, select: { schoolId: true } });
  if (!list) throw new ApiError(404, 'not_found', 'Electoral list not found');
  return list.schoolId;
}

const changed = <Fields extends Record<string, string>>(fields: Fields, before: Record<string, unknown>, input: Record<string, unknown>) =>
  (Object.keys(fields) as (keyof Fields & string)[]).filter(
    (field) => input[field] !== undefined && JSON.stringify(input[field]) !== JSON.stringify(before[field]),
  );

async function refuseUnknownGuardian(tx: Transaction, guardianId: string | null | undefined) {
  if (guardianId && (await tx.guardian.count({ where: { id: guardianId } })) === 0) {
    throw new ApiError(400, 'unknown_guardian', 'This person does not exist');
  }
}

// ---------------------------------------------------------------------------------------------
// Lists.
// ---------------------------------------------------------------------------------------------

/** One list per school and year; the bureau creates it. */
export function createList(db: Database, author: AuditAuthor, input: { schoolId: string; firstYear: number }) {
  return writeElections(
    db,
    author,
    async (tx) => {
      if ((await tx.school.count({ where: { id: input.schoolId } })) === 0) throw new ApiError(400, 'unknown_school', 'This school does not exist');
      return input.schoolId;
    },
    async (tx, audit) => {
      const year = await tx.schoolYear.findUnique({ where: { firstYear: input.firstYear } });
      if (!year) throw new ApiError(400, 'unknown_year', 'This school year does not exist');
      if ((await tx.electoralList.count({ where: { schoolId: input.schoolId, schoolYearId: year.id } })) > 0) {
        throw new ApiError(409, 'list_exists', 'This school already has a list this year');
      }
      const list = await tx.electoralList.create({ data: { schoolId: input.schoolId, schoolYearId: year.id } });
      await audit.record({ action: 'CREATE', objectType: 'ELECTORAL_LIST', objectId: list.id, summary: 'Liste électorale créée' });
      return list;
    },
    true,
  );
}

export function updateList(db: Database, author: AuditAuthor, id: string, input: ListInput) {
  return writeElections(db, author, (tx) => schoolOfList(tx, id), async (tx, audit) => {
    const before = await tx.electoralList.findUniqueOrThrow({ where: { id } });
    const fields = changed(LIST_FIELDS, before, input);
    if (fields.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const list = await tx.electoralList.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'ELECTORAL_LIST',
      objectId: id,
      summary: `Liste électorale modifiée : ${fields.map((field) => LIST_FIELDS[field]).join(', ')}`,
      changes: fields.map((field) => ({ field: LIST_FIELDS[field] })),
    });
    return list;
  });
}

export function deleteList(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeElections(
    db,
    author,
    (tx) => schoolOfList(tx, id),
    async (tx, audit) => {
      await tx.electoralList.delete({ where: { id } });
      await audit.record({ action: 'DELETE', objectType: 'ELECTORAL_LIST', objectId: id, summary: 'Liste électorale supprimée' });
    },
    true,
  );
}

// ---------------------------------------------------------------------------------------------
// Candidates.
// ---------------------------------------------------------------------------------------------

export function addCandidate(db: Database, author: AuditAuthor, listId: string, input: CandidateInput) {
  return writeElections(db, author, (tx) => schoolOfList(tx, listId), async (tx, audit, mayAppointHead) => {
    refuseHeadAppointment(mayAppointHead, input.role === 'HEAD_OF_LIST');
    await refuseUnknownGuardian(tx, input.guardianId);
    const position = (await tx.candidate.count({ where: { listId } })) + 1;
    const candidate = await tx.candidate.create({ data: { ...input, listId, position } });
    await audit.record({ action: 'CREATE', objectType: 'ELECTORAL_LIST', objectId: listId, summary: `Candidat ${position} ajouté` });
    return candidate;
  });
}

async function findCandidate(tx: Transaction, listId: string, id: string) {
  const candidate = await tx.candidate.findFirst({ where: { id, listId } });
  if (!candidate) throw new ApiError(404, 'not_found', 'Candidate not found');
  return candidate;
}

export function updateCandidate(db: Database, author: AuditAuthor, listId: string, id: string, input: Partial<CandidateInput>) {
  return writeElections(db, author, (tx) => schoolOfList(tx, listId), async (tx, audit, mayAppointHead) => {
    const before = await findCandidate(tx, listId, id);
    const becomesHead = input.role === 'HEAD_OF_LIST' && before.role !== 'HEAD_OF_LIST';
    const headChangesPerson = (input.role ?? before.role) === 'HEAD_OF_LIST' && input.guardianId !== undefined && input.guardianId !== before.guardianId;
    refuseHeadAppointment(mayAppointHead, becomesHead || headChangesPerson);
    await refuseUnknownGuardian(tx, input.guardianId);
    const fields = changed(CANDIDATE_FIELDS, before, input);
    if (fields.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const candidate = await tx.candidate.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'ELECTORAL_LIST',
      objectId: listId,
      summary: `Candidat ${before.position} modifié : ${fields.map((field) => CANDIDATE_FIELDS[field]).join(', ')}`,
      changes: fields.map((field) => ({ field: CANDIDATE_FIELDS[field] })),
    });
    return candidate;
  });
}

/** The next ones move up a place. */
export function removeCandidate(db: Database, author: AuditAuthor, listId: string, id: string): Promise<void> {
  return writeElections(db, author, (tx) => schoolOfList(tx, listId), async (tx, audit) => {
    const candidate = await findCandidate(tx, listId, id);
    await tx.candidate.delete({ where: { id } });
    await tx.candidate.updateMany({ where: { listId, position: { gt: candidate.position } }, data: { position: { decrement: 1 } } });
    await audit.record({ action: 'DELETE', objectType: 'ELECTORAL_LIST', objectId: listId, summary: `Candidat ${candidate.position} retiré` });
  });
}

// ---------------------------------------------------------------------------------------------
// Reads.
// ---------------------------------------------------------------------------------------------

export type FeeStatus = 'UP_TO_DATE' | 'TO_REMIND' | 'UNKNOWN';

const CANDIDATE_DETAIL = {
  id: true,
  firstName: true,
  lastName: true,
  role: true,
  result: true,
  notes: true,
  position: true,
  guardian: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      family: {
        select: {
          id: true,
          name: true,
          memberships: { select: { status: true, schoolYear: { select: { firstYear: true } } } },
        },
      },
    },
  },
} as const satisfies Prisma.CandidateSelect;

type CandidateRow = Prisma.CandidateGetPayload<{ select: typeof CANDIDATE_DETAIL }>;

/** A member family is up to date; another is to remind; without a family, nobody can tell. */
export function feeStatusOf(candidate: CandidateRow, now = new Date()): FeeStatus {
  const family = candidate.guardian?.family;
  if (!family) return 'UNKNOWN';
  return standingOf(family.memberships, now).quality === 'MEMBER' ? 'UP_TO_DATE' : 'TO_REMIND';
}

export const presentCandidate = ({ guardian, ...candidate }: CandidateRow, now = new Date()) => ({
  ...candidate,
  feeStatus: feeStatusOf({ guardian, ...candidate }, now),
  guardian: guardian && {
    id: guardian.id,
    firstName: guardian.firstName,
    lastName: guardian.lastName,
    family: guardian.family && { id: guardian.family.id, name: guardian.family.name },
  },
});

export const LIST_DETAIL = {
  id: true,
  registered: true,
  voters: true,
  blankOrInvalid: true,
  seats: true,
  seatsAlpe: true,
  seatsFcpe: true,
  seatsPeep: true,
  seatsOther: true,
  turnoutPercent: true,
  notes: true,
  shown: true,
  nameFormat: true,
  contactEmails: true,
  updatedAt: true,
  school: { select: { id: true, shortName: true, fullName: true, slug: true, type: true, town: true } },
  schoolYear: { select: { firstYear: true } },
  candidates: { orderBy: { position: 'asc' }, select: CANDIDATE_DETAIL },
} as const satisfies Prisma.ElectoralListSelect;

type ListRow = Prisma.ElectoralListGetPayload<{ select: typeof LIST_DETAIL }>;

/** The figures the list computes: expressed votes, turnout, candidates, and seats left unfilled. */
export function presentList({ schoolYear, candidates, updatedAt, ...list }: ListRow, now = new Date()) {
  const presented = candidates.map((candidate) => presentCandidate(candidate, now));
  const expressed = list.voters !== null && list.blankOrInvalid !== null ? Math.max(list.voters - list.blankOrInvalid, 0) : null;
  const turnout =
    list.registered && list.voters !== null ? Math.round((list.voters / list.registered) * 1000) / 10 : list.turnoutPercent;
  const titulars = presented.filter(({ result }) => result === 'TITULAR').length;
  return {
    ...list,
    firstYear: schoolYear.firstYear,
    updatedAt: updatedAt.toISOString(),
    candidates: presented,
    expressed,
    turnout,
    candidateCount: presented.length,
    toRemind: presented.filter(({ feeStatus }) => feeStatus === 'TO_REMIND').length,
    missingTitulars: list.seatsAlpe === null ? null : Math.max(list.seatsAlpe - titulars, 0),
  };
}

export async function readList(db: Database, id: string, schools: string[] | null) {
  const list = await db.electoralList.findUnique({ where: { id }, select: LIST_DETAIL });
  // A list outside one's own schools is as if it did not exist.
  if (!list || (schools && !schools.includes(list.school.id))) throw new ApiError(404, 'not_found', 'Electoral list not found');
  return presentList(list);
}

export async function listLists(db: Database, firstYear: number, schools: string[] | null) {
  const lists = await db.electoralList.findMany({
    where: { schoolYear: { firstYear }, ...(schools && { schoolId: { in: schools } }) },
    orderBy: { school: { shortName: 'asc' } },
    select: LIST_DETAIL,
  });
  return lists.map((list) => presentList(list));
}

/** The candidates of the year whose family has not paid: for « Relances ». */
export async function candidatesToRemind(db: Database, firstYear: number) {
  const lists = await listLists(db, firstYear, null);
  return lists.flatMap(({ id, school, candidates }) =>
    candidates.filter(({ feeStatus }) => feeStatus === 'TO_REMIND').map((candidate) => ({ ...candidate, list: { id, school } })),
  );
}

// ---------------------------------------------------------------------------------------------
// What the public site and the contact form read.
// ---------------------------------------------------------------------------------------------

const publicName = (firstName: string, lastName: string, format: NameFormat) =>
  format === 'FULL' ? `${firstName} ${lastName.toLocaleUpperCase('fr-FR')}` : `${firstName} ${lastName.trim().charAt(0).toLocaleUpperCase('fr-FR')}.`;

/**
 * The school's representatives this year, as its list chose: nobody, its head, or its head and its
 * elected candidates; names written as it chose. Never more.
 */
export async function representativesOf(db: Database, schoolId: string, now = new Date()) {
  const list = await db.electoralList.findFirst({
    where: { schoolId, schoolYear: { firstYear: currentFirstYear(now) } },
    select: {
      shown: true,
      nameFormat: true,
      candidates: { orderBy: { position: 'asc' }, select: { firstName: true, lastName: true, role: true, result: true } },
    },
  });
  if (!list || list.shown === 'NOTHING') return [];
  return list.candidates
    .filter(({ role, result }) => role === 'HEAD_OF_LIST' || (list.shown === 'FULL_LIST' && (result === 'TITULAR' || result === 'SUBSTITUTE')))
    .sort((a, b) => Number(b.role === 'HEAD_OF_LIST') - Number(a.role === 'HEAD_OF_LIST'))
    .map(({ firstName, lastName, role, result }) => ({
      name: publicName(firstName, lastName, list.nameFormat),
      isHeadOfList: role === 'HEAD_OF_LIST',
      result: result === 'TITULAR' || result === 'SUBSTITUTE' ? result : null,
    }));
}

/** Where a message about a school goes: the addresses of its list this year. */
export async function listAddressesOf(db: Pick<Database, 'electoralList'>, schoolId: string, now = new Date()): Promise<string[]> {
  const list = await db.electoralList.findFirst({
    where: { schoolId, schoolYear: { firstYear: currentFirstYear(now) } },
    select: { contactEmails: true },
  });
  return list?.contactEmails ?? [];
}
