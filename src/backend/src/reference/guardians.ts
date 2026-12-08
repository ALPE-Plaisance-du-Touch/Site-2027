import {
  writeWithAudit,
  type AuditAuthor,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Guardian } from '../generated/prisma/client.js';

// Any constant, as long as nothing else locks with it.
const MANDATES_LOCK = 2027_03;

const FIELDS = { firstName: 'prénom', lastName: 'nom', email: 'adresse e-mail' } as const;

export interface GuardianInput {
  firstName: string;
  lastName: string;
  email?: string | null;
}

/**
 * A write on guardians or mandates, one at a time: the order of a team, a renewal and the
 * deletion of a person each depend on several rows.
 */
export function writeMandates<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${MANDATES_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

async function findGuardian(tx: Transaction, id: string): Promise<Guardian> {
  const guardian = await tx.guardian.findUnique({ where: { id } });
  if (!guardian) throw new ApiError(404, 'not_found', 'Guardian not found');
  return guardian;
}

export function createGuardian(
  db: Database,
  author: AuditAuthor,
  input: GuardianInput,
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
  return writeMandates(db, author, async (tx, audit) => {
    const before = await findGuardian(tx, id);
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
export async function eraseGuardian(tx: Transaction, id: string): Promise<void> {
  await tx.mandate.updateMany({
    where: { guardianId: id },
    data: { notes: null, functionEmail: null, displayConsentAt: null },
  });
  await tx.guardian.delete({ where: { id } });
}

export function deleteGuardian(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeMandates(db, author, async (tx, audit) => {
    await findGuardian(tx, id);
    await eraseGuardian(tx, id);
    await audit.record({
      action: 'DELETE',
      objectType: 'GUARDIAN',
      objectId: id,
      summary: 'Personne supprimée',
    });
  });
}
