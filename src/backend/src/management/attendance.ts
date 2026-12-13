import type { AuditAuthor } from '../audit/audit.js';
import { parisMidnight } from '../content/events.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { writeMandates } from '../reference/guardians.js';
import { currentFirstYear } from '../reference/school-years.js';

/** Who ticks the attendance of internal events: the bureau. */
export const ATTENDANCE_MANAGERS = 'BUREAU';

const PERSON = { id: true, firstName: true, lastName: true, family: { select: { id: true, name: true } } } as const;

/** The internal events of a school year, newest first. */
export async function internalEvents(db: Database, firstYear = currentFirstYear()) {
  const events = await db.event.findMany({
    where: {
      visibility: 'INTERNAL',
      startsAt: { gte: parisMidnight(`${firstYear}-09-01`), lt: parisMidnight(`${firstYear + 1}-09-01`) },
    },
    orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    select: { id: true, title: true, startsAt: true, allDay: true, _count: { select: { attendances: true } } },
  });
  return events.map(({ _count, ...event }) => ({ ...event, attendees: _count.attendances }));
}

export async function eventAttendance(db: Database, id: string) {
  const event = await db.event.findFirst({
    where: { id, visibility: 'INTERNAL' },
    select: {
      id: true,
      title: true,
      startsAt: true,
      allDay: true,
      attendances: {
        orderBy: [{ guardian: { lastName: 'asc' } }, { guardian: { firstName: 'asc' } }],
        select: { guardian: { select: PERSON } },
      },
    },
  });
  if (!event) throw new ApiError(404, 'not_found', 'Internal event not found');
  const { attendances, ...rest } = event;
  return { ...rest, attendees: attendances.map(({ guardian }) => guardian) };
}

/** Ticks and unticks people at once, as the form sends them. */
export function setAttendance(db: Database, author: AuditAuthor, eventId: string, { present, absent }: { present: string[]; absent: string[] }) {
  return writeMandates(db, author, async (tx, audit) => {
    if ((await tx.event.count({ where: { id: eventId, visibility: 'INTERNAL' } })) === 0) {
      throw new ApiError(404, 'not_found', 'Internal event not found');
    }
    const wanted = [...new Set(present)];
    if (wanted.length > 0 && (await tx.guardian.count({ where: { id: { in: wanted } } })) !== wanted.length) {
      throw new ApiError(400, 'unknown_guardian', 'A person ticked does not exist');
    }
    const added = await tx.attendance.createMany({ data: wanted.map((guardianId) => ({ eventId, guardianId })), skipDuplicates: true });
    const removed = await tx.attendance.deleteMany({
      where: { eventId, guardianId: { in: absent.filter((id) => !wanted.includes(id)) } },
    });
    if (added.count + removed.count === 0) {
      audit.nothingToRecord();
      return;
    }
    await audit.record({
      action: 'UPDATE',
      objectType: 'ATTENDANCE',
      objectId: eventId,
      summary: `Présences enregistrées : ${added.count} ajoutée(s), ${removed.count} retirée(s)`,
    });
  });
}
