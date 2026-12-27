import {
  writeWithAudit,
  type AuditAuthor,
  type AuditChange,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { EventType, EventVisibility, Prisma } from '../generated/prisma/client.js';
import { currentFirstYear, labelOfYear } from '../reference/school-years.js';
import {
  AUTHORS,
  EMPTY_CONTENT,
  accountOf,
  checkContentFiles,
  recordUses,
  refuseUndescribedFiles,
  type ContentFiles,
} from './publication.js';
import type { RichContent } from './rich-content.js';

// Any constant, as long as nothing else locks with it.
const EVENTS_LOCK = 2027_06;

// ---------------------------------------------------------------------------------------------
// Dates. An all-day event is given by days, in Paris; any other by instants.
// ---------------------------------------------------------------------------------------------

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function parisParts(instant: Date) {
  const parts = Object.fromEntries(PARIS.formatToParts(instant).map(({ type, value }) => [type, value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    asUtc: Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    ),
  };
}

/** The day in Paris at that instant, as « 2027-03-14 ». */
export const parisDay = (instant: Date): string => parisParts(instant).day;

/** Midnight in Paris at the start of that day, summer time included. */
export function parisMidnight(day: string): Date {
  const wall = Date.parse(`${day}T00:00:00Z`);
  const offsetAt = (instant: number) => parisParts(new Date(instant)).asUtc - Math.floor(instant / 1000) * 1000;
  let instant = wall - offsetAt(wall);
  // Once more, in case the offset changed between the two guesses.
  instant = wall - offsetAt(instant);
  return new Date(instant);
}

const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
const previousDay = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/** The dates as given and shown: days for an all-day event, instants otherwise. */
export interface EventDates {
  allDay: boolean;
  startsAt: string;
  endsAt: string | null;
}

/** The dates as stored: an instant each, the end being when the event is over. */
export interface StoredDates {
  allDay: boolean;
  startsAt: Date;
  endsAt: Date | null;
}

const refuse = (message: string) => new ApiError(400, 'invalid_dates', message);

function readInstant(field: string, value: string): Date {
  // Days alone would be read as midnight in London: an hour is required.
  if (DAY.test(value)) throw refuse(`${field}: give the hour, or make the event all day`);
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) throw refuse(`${field}: not a date and time`);
  return instant;
}

function readDay(field: string, value: string): string {
  if (!DAY.test(value)) throw refuse(`${field}: an all-day event takes days, without hours`);
  if (Number.isNaN(Date.parse(`${value}T00:00:00Z`))) throw refuse(`${field}: not a day`);
  return value;
}

/** Checks the dates of an event, and turns them into instants. */
export function storedDates({ allDay, startsAt, endsAt }: EventDates): StoredDates {
  if (allDay) {
    const first = readDay('startsAt', startsAt);
    const last = endsAt === null ? first : readDay('endsAt', endsAt);
    if (last < first) throw refuse('endsAt: the last day comes before the first');
    return { allDay, startsAt: parisMidnight(first), endsAt: parisMidnight(nextDay(last)) };
  }
  const start = readInstant('startsAt', startsAt);
  const end = endsAt === null ? null : readInstant('endsAt', endsAt);
  if (end && end <= start) throw refuse('endsAt: the end comes before the start');
  return { allDay, startsAt: start, endsAt: end };
}

/** Back to days for an all-day event, the last one included. */
export function shownDates({ allDay, startsAt, endsAt }: StoredDates): EventDates {
  if (!allDay) return { allDay, startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() ?? null };
  return {
    allDay,
    startsAt: parisDay(startsAt),
    endsAt: endsAt ? previousDay(parisDay(endsAt)) : null,
  };
}

/** The school year of the event, by its start in Paris. */
export const schoolYearOf = (startsAt: Date): string => labelOfYear(currentFirstYear(startsAt));

/** Upcoming until it is over: its end, or its start when it has none. */
export function whereWhen(when: 'upcoming' | 'past', now = new Date()): Prisma.EventWhereInput {
  // Spelled out both ways: NOT on a null end would leave the event out of both lists.
  return when === 'upcoming'
    ? { OR: [{ endsAt: { gt: now } }, { endsAt: null, startsAt: { gt: now } }] }
    : { OR: [{ endsAt: { lte: now } }, { endsAt: null, startsAt: { lte: now } }] };
}

// ---------------------------------------------------------------------------------------------
// Writes.
// ---------------------------------------------------------------------------------------------

/** Every field a person fills in, and how the audit log names it. */
const FIELDS = {
  title: 'titre',
  slug: 'adresse',
  allDay: 'journée entière',
  startsAt: 'début',
  endsAt: 'fin',
  type: 'type',
  placeId: 'lieu',
  actionId: 'catégorie',
  body: 'description',
  imageId: 'image',
  visibility: 'visibilité',
  statusNote: 'mention',
  externalUrl: 'lien externe',
} as const;

/** Values the log may keep: the rest is free text. */
const LOGGED_VALUES: ReadonlySet<string> = new Set([
  'title',
  'slug',
  'allDay',
  'startsAt',
  'endsAt',
  'type',
  'placeId',
  'actionId',
  'imageId',
  'visibility',
  'externalUrl',
]);

export interface EventInput extends EventDates {
  title: string;
  slug: string;
  type: EventType;
  placeId: string | null;
  actionId: string | null;
  body: RichContent;
  imageId: string | null;
  visibility: EventVisibility;
  statusNote: string | null;
  externalUrl: string | null;
}

export type NewEvent = Partial<EventInput> & Pick<EventInput, 'title' | 'slug' | 'type' | 'startsAt'>;

export const EVENT_INCLUDE = {
  ...AUTHORS,
  place: { select: { id: true, name: true, postalAddress: true } },
  action: { select: { id: true, name: true, slug: true } },
} as const;
export type EventRecord = Prisma.EventGetPayload<{ include: typeof EVENT_INCLUDE }>;

const filesOf = (event: Pick<EventInput, 'body' | 'imageId'>): ContentFiles => ({
  contents: [event.body],
  images: { imageId: event.imageId },
});

function currentInput(event: EventRecord): EventInput {
  return {
    title: event.title,
    slug: event.slug,
    ...shownDates(event),
    type: event.type,
    placeId: event.placeId,
    actionId: event.actionId,
    body: event.body as unknown as RichContent,
    imageId: event.imageId,
    visibility: event.visibility,
    statusNote: event.statusNote,
    externalUrl: event.externalUrl,
  };
}

function writeEvents<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${EVENTS_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

/** What a program may not see is, for it, not there. A migration sees the internal events too. */
export interface EventReach {
  publicOnly: boolean;
}

async function findEvent(tx: Transaction, id: string, reach: EventReach): Promise<EventRecord> {
  const event = await tx.event.findUnique({ where: { id }, include: EVENT_INCLUDE });
  if (!event || (reach.publicOnly && event.visibility !== 'PUBLIC')) {
    throw new ApiError(404, 'not_found', 'Event not found');
  }
  return event;
}

async function checkFields(tx: Transaction, input: EventInput, reach: EventReach, id?: string) {
  if (reach.publicOnly && input.visibility !== 'PUBLIC') {
    throw new ApiError(403, 'import_only', 'visibility: only a migration token handles internal events');
  }
  const taken = await tx.event.count({ where: { slug: input.slug, ...(id && { id: { not: id } }) } });
  if (taken > 0) throw new ApiError(400, 'slug_taken', 'slug: another event uses this address');
  if (input.placeId && !(await tx.place.findUnique({ where: { id: input.placeId } }))) {
    throw new ApiError(400, 'invalid_link', 'placeId: unknown place');
  }
  if (input.actionId && !(await tx.contentAction.findUnique({ where: { id: input.actionId } }))) {
    throw new ApiError(400, 'invalid_link', 'actionId: unknown action');
  }
  const files = filesOf(input);
  await checkContentFiles(tx, files);
  return files;
}

function dataOf(input: EventInput) {
  const { body, startsAt, endsAt, allDay, ...fields } = input;
  return { ...fields, ...storedDates({ allDay, startsAt, endsAt }), body: body as unknown as Prisma.InputJsonValue };
}

export function createEvent(
  db: Database,
  author: AuditAuthor,
  input: NewEvent,
  reach: EventReach,
): Promise<EventRecord> {
  return writeEvents(db, author, async (tx, audit) => {
    const fields: EventInput = {
      allDay: false,
      endsAt: null,
      placeId: null,
      actionId: null,
      body: EMPTY_CONTENT,
      imageId: null,
      visibility: 'PUBLIC',
      statusNote: null,
      externalUrl: null,
      ...input,
    };
    const data = dataOf(fields);
    const files = await checkFields(tx, fields, reach);
    const accountId = await accountOf(tx, author);
    const event = await tx.event.create({
      data: { ...data, createdById: accountId, updatedById: accountId },
      include: EVENT_INCLUDE,
    });
    await recordUses(tx, 'EVENT', event.id, files);
    await audit.record({ action: 'CREATE', objectType: 'EVENT', objectId: event.id, summary: 'Événement créé' });
    return event;
  });
}

export function updateEvent(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<EventInput>,
  reach: EventReach,
): Promise<EventRecord> {
  return writeEvents(db, author, async (tx, audit) => {
    const before = await findEvent(tx, id, reach);
    const current = currentInput(before);
    const after: EventInput = { ...current, ...input };
    // Its end, kept in the old form, would be refused: the start is required again, the end not.
    if (input.allDay !== undefined && input.allDay !== current.allDay && input.endsAt === undefined) {
      after.endsAt = null;
    }
    const data = dataOf(after);
    // Compared once stored: « 2027-03-14T18:00:00+01:00 » and « …T17:00:00Z » are the same.
    const now = currentInput({ ...before, ...data } as EventRecord);
    const changed = (Object.keys(FIELDS) as (keyof EventInput)[]).filter(
      (field) => JSON.stringify(now[field]) !== JSON.stringify(current[field]),
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    const files = await checkFields(tx, after, reach, id);
    // A published event stays publishable at each save.
    if (before.state === 'PUBLISHED') await refuseUndescribedFiles(tx, files);

    const event = await tx.event.update({
      where: { id },
      data: { ...data, updatedById: await accountOf(tx, author) },
      include: EVENT_INCLUDE,
    });
    await recordUses(tx, 'EVENT', id, files);
    await audit.record({
      action: 'UPDATE',
      objectType: 'EVENT',
      objectId: id,
      summary: `Événement modifié : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: logged(current[field]), to: logged(now[field]) }
            : { field },
      ),
    });
    return event;
  });
}

const logged = (value: unknown) => (value === null ? null : String(value));

export function publishEvent(
  db: Database,
  author: AuditAuthor,
  id: string,
  reach: EventReach,
  publishedAt: Date = new Date(),
): Promise<EventRecord> {
  return writeEvents(db, author, async (tx, audit) => {
    const before = await findEvent(tx, id, reach);
    await refuseUndescribedFiles(tx, filesOf(currentInput(before)));
    const event = await tx.event.update({
      where: { id },
      data: { state: 'PUBLISHED', publishedAt, updatedById: await accountOf(tx, author) },
      include: EVENT_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'EVENT',
      objectId: id,
      summary: publishedAt > new Date() ? 'Événement programmé' : 'Événement publié',
      changes: [
        { field: 'publishedAt', from: before.publishedAt?.toISOString() ?? null, to: publishedAt.toISOString() },
      ],
    });
    return event;
  });
}

export function unpublishEvent(
  db: Database,
  author: AuditAuthor,
  id: string,
  reach: EventReach,
): Promise<EventRecord> {
  return writeEvents(db, author, async (tx, audit) => {
    const before = await findEvent(tx, id, reach);
    if (before.state === 'DRAFT') {
      audit.nothingToRecord();
      return before;
    }
    const event = await tx.event.update({
      where: { id },
      data: { state: 'DRAFT', publishedAt: null, updatedById: await accountOf(tx, author) },
      include: EVENT_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'EVENT',
      objectId: id,
      summary: 'Événement repassé en brouillon',
    });
    return event;
  });
}

/** Its files are freed with it. */
export async function deleteEvent(db: Database, author: AuditAuthor, id: string, reach: EventReach) {
  await writeEvents(db, author, async (tx, audit) => {
    await findEvent(tx, id, reach);
    await tx.mediaUse.deleteMany({ where: { contentKind: 'EVENT', contentId: id } });
    await tx.event.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'EVENT', objectId: id, summary: 'Événement supprimé' });
  });
}
