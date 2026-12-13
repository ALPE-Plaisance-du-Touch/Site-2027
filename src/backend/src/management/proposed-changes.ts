import type { AuditAuthor } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Prisma, ProposedChangeState } from '../generated/prisma/client.js';
import { refuseIfLinked } from '../reference/guardians.js';
import { FAMILY_MANAGERS, PERSON_FIELDS, writeFamilies } from './families.js';
import { storedPhone } from './normalize.js';

/** Who decides the proposed changes: those who manage families. */
export const CHANGE_DECIDERS = FAMILY_MANAGERS;

type ChangedField = 'firstName' | 'lastName' | 'phone' | 'occupation';
const IDENTITY: ReadonlySet<string> = new Set(['firstName', 'lastName']);

export const CHANGE_DETAIL = {
  id: true,
  field: true,
  currentValue: true,
  proposedValue: true,
  state: true,
  createdAt: true,
  decidedAt: true,
  decidedBy: { select: { id: true, name: true } },
  membership: { select: { id: true, schoolYear: { select: { firstYear: true } } } },
  guardian: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      rank: true,
      family: { select: { id: true, name: true } },
    },
  },
} as const satisfies Prisma.ProposedChangeSelect;

export async function listChanges(db: Database, state: ProposedChangeState, window: { skip: number; take: number }) {
  const where = { state };
  const [items, total] = await Promise.all([
    db.proposedChange.findMany({
      where,
      orderBy: state === 'PENDING' ? [{ createdAt: 'asc' }, { id: 'asc' }] : [{ decidedAt: 'desc' }, { id: 'asc' }],
      ...window,
      select: CHANGE_DETAIL,
    }),
    db.proposedChange.count({ where }),
  ]);
  return { items, total };
}

/** Accepts or refuses a change still waiting. Accepted, its value replaces the current one. */
export function decideChange(db: Database, author: AuditAuthor, id: string, isAccepted: boolean) {
  return writeFamilies(db, author, async (tx, audit, isAdmin, accountId) => {
    const change = await tx.proposedChange.findUnique({ where: { id } });
    if (!change) throw new ApiError(404, 'not_found', 'Proposed change not found');
    if (change.state !== 'PENDING') throw new ApiError(409, 'already_decided', 'This change was already decided');
    const field = change.field as ChangedField;
    const label = PERSON_FIELDS[field];

    if (isAccepted) {
      if (IDENTITY.has(field) && !isAdmin) await refuseIfLinked(tx, change.guardianId);
      const value = field === 'phone' ? storedPhone(change.proposedValue) : change.proposedValue;
      if (!value) throw new ApiError(409, 'invalid_value', 'The proposed value is no longer valid');
      await tx.guardian.update({ where: { id: change.guardianId }, data: { [field]: value } });
      await audit.record({
        action: 'UPDATE',
        objectType: 'GUARDIAN',
        objectId: change.guardianId,
        summary: `Modification proposée acceptée : ${label}`,
        changes: [{ field: label }],
      });
    }
    await tx.proposedChange.update({
      where: { id },
      data: { state: isAccepted ? 'ACCEPTED' : 'REFUSED', decidedAt: new Date(), decidedById: accountId },
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'PROPOSED_CHANGE',
      objectId: id,
      summary: isAccepted ? `Modification acceptée : ${label}` : `Modification refusée : ${label}`,
    });
  });
}
