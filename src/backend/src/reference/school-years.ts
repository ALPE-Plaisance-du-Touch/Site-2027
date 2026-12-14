import {
  writeWithAudit,
  type AuditAuthor,
  type AuditChange,
  type Transaction,
} from '../audit/audit.js';
import { isStillReferenced, type Database } from '../db.js';
import { ApiError } from '../errors.js';
import { Prisma, type SchoolYear } from '../generated/prisma/client.js';

const SEPTEMBER = 9;

// A school year starts at midnight in Paris, whatever the time zone of the server.
const PARIS_MONTH = new Intl.DateTimeFormat('en', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: 'numeric',
});

// The association was founded in 1987: no year of its archive can be older.
export const OLDEST_YEAR = 1987;
export const NEWEST_YEAR = 2100;

export type YearStatus = 'upcoming' | 'current' | 'previous' | 'archived';

export interface YearSettings {
  feeCents?: number | null;
  helloAssoFormSlug?: string | null;
}

/** The calendar year and month (1 to 12) in Paris. */
export function parisMonth(now = new Date()): { year: number; month: number } {
  const parts = PARIS_MONTH.formatToParts(now);
  const read = (type: 'year' | 'month') =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: read('year'), month: read('month') };
}

/** First calendar year of the school year in progress: 2026 from September 2026 to August 2027. */
export function currentFirstYear(now = new Date()): number {
  const { year, month } = parisMonth(now);
  return month >= SEPTEMBER ? year : year - 1;
}

const JULY = 7;

/** The year a family joins: the one in progress until 30 June, the next one from 1 July, in Paris. */
export function membershipFirstYear(now = new Date()): number {
  const { year, month } = parisMonth(now);
  return month >= JULY ? year : year - 1;
}

export function statusOfYear(firstYear: number, now = new Date()): YearStatus {
  const current = currentFirstYear(now);
  if (firstYear > current) return 'upcoming';
  if (firstYear === current) return 'current';
  return firstYear === current - 1 ? 'previous' : 'archived';
}

export function labelOfYear(firstYear: number): string {
  return `${firstYear}-${firstYear + 1}`;
}

async function findYear(tx: Transaction, id: string): Promise<SchoolYear> {
  const year = await tx.schoolYear.findUnique({ where: { id } });
  if (!year) throw new ApiError(404, 'not_found', 'School year not found');
  return year;
}

/** The database decides what is taken: checking first would leave a gap. */
async function explainConflict<Result>(
  db: Database,
  firstYear: number | null,
  write: Promise<Result>,
): Promise<Result> {
  try {
    return await write;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error;
    }
    if (firstYear !== null && (await db.schoolYear.count({ where: { firstYear } })) > 0) {
      throw new ApiError(409, 'year_taken', 'This school year already exists');
    }
    throw new ApiError(409, 'campaign_taken', 'Another school year uses this HelloAsso campaign');
  }
}

export function createSchoolYear(
  db: Database,
  author: AuditAuthor,
  {
    firstYear,
    feeCents = null,
    helloAssoFormSlug = null,
  }: YearSettings & { firstYear: number },
): Promise<SchoolYear> {
  return explainConflict(
    db,
    firstYear,
    writeWithAudit(db, author, async (tx, audit) => {
      const year = await tx.schoolYear.create({
        data: { firstYear, feeCents, helloAssoFormSlug },
      });
      await audit.record({
        action: 'CREATE',
        objectType: 'SCHOOL_YEAR',
        objectId: year.id,
        summary: `Année scolaire ${labelOfYear(firstYear)} créée`,
      });
      return year;
    }),
  );
}

/** Changes the settings of a year, never the year itself: its mandates would move with it. */
export function updateSchoolYear(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: YearSettings,
): Promise<SchoolYear> {
  return explainConflict(
    db,
    null,
    writeWithAudit(db, author, async (tx, audit) => {
      const before = await findYear(tx, id);
      const { feeCents, helloAssoFormSlug } = { ...before, ...input };
      const changes: AuditChange[] = [];
      const done: string[] = [];
      if (feeCents !== before.feeCents) {
        const textOf = (cents: number | null) => (cents === null ? null : String(cents));
        changes.push({ field: 'feeCents', from: textOf(before.feeCents), to: textOf(feeCents) });
        done.push('cotisation');
      }
      if (helloAssoFormSlug !== before.helloAssoFormSlug) {
        changes.push({
          field: 'helloAssoFormSlug',
          from: before.helloAssoFormSlug,
          to: helloAssoFormSlug,
        });
        done.push('campagne HelloAsso');
      }
      if (changes.length === 0) {
        audit.nothingToRecord();
        return before;
      }

      const year = await tx.schoolYear.update({
        where: { id },
        data: { feeCents, helloAssoFormSlug },
      });
      await audit.record({
        action: 'UPDATE',
        objectType: 'SCHOOL_YEAR',
        objectId: id,
        summary: `Année scolaire ${labelOfYear(year.firstYear)} modifiée : ${done.join(', ')}`,
        changes,
      });
      return year;
    }),
  );
}

/** For an entry error: a year with mandates stays, as the archive of the association. */
export async function deleteSchoolYear(
  db: Database,
  author: AuditAuthor,
  id: string,
): Promise<void> {
  await writeWithAudit(db, author, async (tx, audit) => {
    const { firstYear } = await findYear(tx, id);
    await tx.schoolYear.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'SCHOOL_YEAR',
      objectId: id,
      summary: `Année scolaire ${labelOfYear(firstYear)} supprimée`,
    });
  }).catch((error: unknown) => {
    if (!isStillReferenced(error)) throw error;
    throw new ApiError(409, 'year_in_use', 'Something refers to this school year');
  });
}
