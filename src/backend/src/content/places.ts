import { writeWithAudit, type AuditAuthor, type AuditChange, type Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Place } from '../generated/prisma/client.js';

/** Where events take place. A venue is public: its name and address may be logged. */

export interface PlaceInput {
  name: string;
  postalAddress: string;
}

const FIELDS = { name: 'nom', postalAddress: 'adresse' } as const;

async function findPlace(tx: Transaction, id: string): Promise<Place> {
  const place = await tx.place.findUnique({ where: { id } });
  if (!place) throw new ApiError(404, 'not_found', 'Place not found');
  return place;
}

export function createPlace(db: Database, author: AuditAuthor, input: PlaceInput): Promise<Place> {
  return writeWithAudit(db, author, async (tx, audit) => {
    const place = await tx.place.create({ data: input });
    await audit.record({ action: 'CREATE', objectType: 'PLACE', objectId: place.id, summary: 'Lieu créé' });
    return place;
  });
}

export function updatePlace(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<PlaceInput>,
): Promise<Place> {
  return writeWithAudit(db, author, async (tx, audit) => {
    const before = await findPlace(tx, id);
    const changed = (Object.keys(FIELDS) as (keyof PlaceInput)[]).filter(
      (field) => input[field] !== undefined && input[field] !== before[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }
    const place = await tx.place.update({ where: { id }, data: input });
    await audit.record({
      action: 'UPDATE',
      objectType: 'PLACE',
      objectId: id,
      summary: `Lieu modifié : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map((field): AuditChange => ({ field, from: before[field], to: place[field] })),
    });
    return place;
  });
}

/** Only while no event takes place there, past ones included. */
export async function deletePlace(db: Database, author: AuditAuthor, id: string): Promise<void> {
  await writeWithAudit(db, author, async (tx, audit) => {
    await findPlace(tx, id);
    // Locks the place, so that no event moves there meanwhile.
    await tx.$queryRaw`SELECT id FROM place WHERE id = ${id} FOR UPDATE`;
    const events = await tx.event.count({ where: { placeId: id } });
    if (events > 0) {
      throw new ApiError(409, 'place_in_use', `${events} event(s) take place there: move them first`);
    }
    await tx.place.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'PLACE', objectId: id, summary: 'Lieu supprimé' });
  });
}
