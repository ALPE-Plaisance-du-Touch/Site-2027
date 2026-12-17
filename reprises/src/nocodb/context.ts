import type { Journal } from '../journal.ts';
import type { Report } from '../report.ts';
import type { SiteApi } from '../wordpress/site-api.ts';
import { instant, link, text, type NocoDb, type Row, type TableName } from './read.ts';

export interface Context {
  source: NocoDb;
  site: SiteApi;
  journal: Journal;
  report: Report;
  now: Date;
}

// The periods of `src/backend/src/retention/retention.ts`: what it would delete is not imported.
const YEARS_KEEPING_PEOPLE = 3;
const YEARS_KEEPING_CANDIDATES = 1;
const MONTHS_KEEPING_RECORDS = 12;

export const PAST_RETENTION = 'past retention';

/** Written for a name NocoDB lacks: the site's comparisons read it as unknown. */
export const NO_NAME = '—';

/** The first calendar year of the school year in progress, in Paris. */
export function currentFirstYear(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).format(now);
  const [year, month] = parts.split('-').map(Number) as [number, number];
  return month >= 9 ? year : year - 1;
}

export const isYearKept = (firstYear: number, now: Date) => firstYear >= currentFirstYear(now) - YEARS_KEEPING_PEOPLE;

export const isCandidateYearKept = (firstYear: number, now: Date) =>
  firstYear >= currentFirstYear(now) - YEARS_KEEPING_CANDIDATES;

/** Whether a record without any year was made less than three years ago, or at an unknown date. */
export function isRecent(row: Row, now: Date): boolean {
  const created = instant(row, 'CreatedAt');
  if (!created) return true;
  const limit = new Date(now);
  limit.setUTCFullYear(limit.getUTCFullYear() - YEARS_KEEPING_PEOPLE);
  return new Date(created) >= limit;
}

/** Whether a channel request or gap is still kept, by the date its period runs from. */
export function isRecordKept(date: string, now: Date): boolean {
  const limit = new Date(now);
  limit.setUTCMonth(limit.getUTCMonth() - MONTHS_KEEPING_RECORDS);
  return new Date(date) >= limit;
}

/** 2026 for a school year « 2026-2027 ». */
export function firstYearOf(year: Row): number | null {
  const found = text(year, 'Libellé')?.match(/^(\d{4})\s*[-–/]\s*\d{2,4}$/) ?? text(year, 'Début')?.match(/^(\d{4})-/);
  return found ? Number(found[1]) : null;
}

/** The first year of the school year a row hangs on, by its link « Année scolaire ». */
export function yearLookup({ years }: NocoDb): (row: Row) => number | null {
  const firstYears = new Map(years.map((year) => [year.id, firstYearOf(year)]));
  return (row) => firstYears.get(link(row, 'Année scolaire') ?? '') ?? null;
}

export const byId = (source: NocoDb, table: TableName) => new Map(source[table].map((row) => [row.id, row]));

/** The rows that share a link, by the record it points to. */
export function groupBy(rows: Row[], column: string): Map<string, Row[]> {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const id = link(row, column);
    if (!id) continue;
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

/** The site's value for a fixed choice of NocoDB, or undefined when it has no equivalent. */
export const choice = <Value extends string>(
  row: Row,
  column: string,
  values: Readonly<Record<string, Value>>,
): Value | undefined => values[text(row, column) ?? ''];
