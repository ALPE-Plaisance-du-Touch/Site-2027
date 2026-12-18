import {
  writeWithAudit,
  type AuditAuthor,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import { requireStillAllowed } from '../auth/access.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { CareersForumStatus, Guardian } from '../generated/prisma/client.js';

// Any constant, as long as nothing else locks with it. Families take it too: they write the same
// people.
export const PEOPLE_LOCK = 2027_03;

const FIELDS = { firstName: 'prénom', lastName: 'nom', email: 'adresse e-mail' } as const;

export interface GuardianInput {
  firstName: string;
  lastName: string;
  email?: string | null;
}

/** With what only a migration gives a person without a family. The phone is stored normalised. */
export interface NewGuardian extends GuardianInput {
  phone?: string | null;
  occupation?: string | null;
  careersForum?: CareersForumStatus | null;
}

/**
 * A write on guardians or mandates, one at a time: the order of a team, a renewal and the
 * deletion of a person each depend on several rows. The right of the author is checked again under
 * the lock, because a mandate that has just ended must not give another one.
 */
export function writeMandates<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder, isAdmin: boolean) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PEOPLE_LOCK}::bigint)`;
    const { isAdmin } = await requireStillAllowed(tx, author, 'BUREAU');
    return write(tx, audit, isAdmin);
  });
}

async function findGuardian(tx: Transaction, id: string): Promise<Guardian> {
  const guardian = await tx.guardian.findUnique({ where: { id } });
  if (!guardian) throw new ApiError(404, 'not_found', 'Guardian not found');
  return guardian;
}

/**
 * The account linked to a person holds the rights of their mandates. Turning the record into
 * someone else would hand these rights to the wrong account: only an administrator may touch it.
 */
export async function refuseIfLinked(tx: Transaction, id: string): Promise<void> {
  if ((await tx.user.count({ where: { guardianId: id } })) > 0) {
    throw new ApiError(
      403,
      'linked_to_account',
      'Only an administrator may change a person linked to an account',
    );
  }
}

export function createGuardian(
  db: Database,
  author: AuditAuthor,
  input: NewGuardian,
): Promise<Guardian> {
  return writeMandates(db, author, async (tx, audit) => {
    const guardian = await tx.guardian.create({ data: input });
    await audit.record({
      action: 'CREATE',
      objectType: 'GUARDIAN',
      objectId: guardian.id,
      summary: 'Personne créée',
    });
    return guardian;
  });
}

export function updateGuardian(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<GuardianInput>,
): Promise<Guardian> {
  return writeMandates(db, author, async (tx, audit, isAdmin) => {
    const before = await findGuardian(tx, id);
    if (!isAdmin) await refuseIfLinked(tx, id);
    const after = { ...before, ...input };
    const changed = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter(
      (field) => after[field] !== before[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const guardian = await tx.guardian.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'GUARDIAN',
      objectId: id,
      summary: `Personne modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      // Without the values: they are what identifies the person.
      changes: changed.map((field) => ({ field })),
    });
    return guardian;
  });
}

/** Deletes a person and what their mandates say about them. The functions stay in the archive. */
export async function eraseGuardian(
  tx: Transaction,
  audit: AuditRecorder,
  id: string,
): Promise<void> {
  const account = await tx.user.findUnique({ where: { guardianId: id }, select: { id: true } });
  if (account) {
    // The database clears the link by itself, but the account loses rights: leave a trace there.
    await audit.record({
      action: 'UPDATE',
      objectType: 'ACCOUNT',
      objectId: account.id,
      summary: 'Compte délié d’une personne supprimée',
      changes: [{ field: 'guardianId', from: id, to: null }],
    });
  }
  await tx.mandate.updateMany({
    where: { guardianId: id },
    data: { notes: null, functionEmail: null, displayConsentAt: null },
  });
  const { familyId } = await tx.guardian.delete({ where: { id } });
  // The other parent of the family, if any, becomes parent 1.
  if (familyId) await tx.guardian.updateMany({ where: { familyId, rank: 'SECOND' }, data: { rank: 'FIRST' } });
}

export function deleteGuardian(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeMandates(db, author, async (tx, audit, isAdmin) => {
    await findGuardian(tx, id);
    if (!isAdmin) await refuseIfLinked(tx, id);
    await eraseGuardian(tx, audit, id);
    await audit.record({
      action: 'DELETE',
      objectType: 'GUARDIAN',
      objectId: id,
      summary: 'Personne supprimée',
    });
  });
}
