import { importRows } from '../journal.ts';
import { firstYearOf, type Context } from './context.ts';
import { cents, link, text, type Row } from './read.ts';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

interface SiteYear {
  id: string;
  firstYear: number;
  feeCents: number | null;
  helloAssoFormSlug: string | null;
}

/** Every school year, with its fee and its HelloAsso form. */
export async function importYears({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'years';
  const existing = new Map((await site.listAll<SiteYear>('/api/school-years')).map((year) => [year.firstYear, year]));
  const rows = source.years.filter((row) => {
    if (firstYearOf(row) !== null) return true;
    report.leave(kind, 'no readable label nor start');
    return false;
  });
  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const firstYear = firstYearOf(row)!;
      const slug = text(row, 'HelloAsso formSlug');
      const isSlug = slug !== null && SLUG.test(slug);
      if (slug && !isSlug) report.list(kind, row.id, 'HelloAsso form left out: unreadable');
      const feeCents = cents(row, 'Cotisation');
      const given = { ...(feeCents !== null && { feeCents }), ...(isSlug && { helloAssoFormSlug: slug }) };
      const known = existing.get(firstYear);
      if (!known) {
        const { id } = await site.post<{ id: string }>('/api/school-years', { firstYear, ...given });
        return { outcome: 'created', siteId: id };
      }
      if (Object.entries(given).every(([field, value]) => known[field as keyof SiteYear] === value)) {
        return { outcome: 'skipped', siteId: known.id };
      }
      await site.patch(`/api/school-years/${known.id}`, given);
      return { outcome: 'updated', siteId: known.id };
    },
  });
}

interface SiteSchool {
  id: string;
  shortName: string;
  fullName: string;
  helloAssoLabel: string | null;
  attachedTo: { id: string } | null;
}

// Words that say what kind of school it is, or nothing: never enough to tell two apart.
const COMMON = new Set(
  (
    'a au aux d de des du en et l la le les ecole ecoles groupe scolaire maternelle mat elementaire elem ' +
    'primaire college lycee polyvalent general technologique'
  ).split(' '),
);
const FIGURES: Readonly<Record<string, string>> = { '3': 'trois' };

/** The words that tell a school apart, folded. */
function wordsOf(name: string): Set<string> {
  const words = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !COMMON.has(word));
  return new Set(words.map((word) => FIGURES[word] ?? word));
}

const isWithin = (some: Set<string>, all: Set<string>) => some.size > 0 && [...some].every((word) => all.has(word));

/**
 * The school of the site a name designates: by its HelloAsso label, or the only one whose short
 * name is within it, or whose full name holds all of it. Two candidates are no answer.
 */
export function matchSchool<School extends Pick<SiteSchool, 'shortName' | 'fullName' | 'helloAssoLabel'>>(
  name: string,
  schools: readonly School[],
): School | null {
  const labelled = schools.find(({ helloAssoLabel }) => helloAssoLabel === name);
  if (labelled) return labelled;
  const words = wordsOf(name);
  const found = schools.filter(
    ({ shortName, fullName }) => isWithin(wordsOf(shortName), words) || isWithin(words, wordsOf(fullName)),
  );
  return found.length === 1 ? found[0]! : null;
}

/**
 * The schools came with the WordPress, which knows more of them. NocoDB gives each its HelloAsso
 * label, by which an order finds it, and the school it is attached to. None is created here.
 */
export async function importSchools({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'schools';
  const schools = await site.listAll<SiteSchool>('/api/schools');
  const labelled = new Set(schools.filter(({ helloAssoLabel }) => helloAssoLabel).map(({ id }) => id));
  const nameOf = (row: Row) => text(row, 'Nom', 200) ?? '';
  const rows = source.schools.filter((row) => {
    if (journal.get(kind, row.id) !== undefined || matchSchool(nameOf(row), schools)) return true;
    report.leave(kind, 'not on the site');
    report.list(kind, row.id, 'not on the site: its children keep its name, typed in full');
    return false;
  });
  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const school = matchSchool(nameOf(row), schools)!;
      if (school.helloAssoLabel === nameOf(row)) return { outcome: 'skipped', siteId: school.id };
      if (labelled.has(school.id)) {
        report.list(kind, row.id, 'its school already has another HelloAsso label, kept');
        return { outcome: 'skipped', siteId: school.id };
      }
      await site.patch(`/api/schools/${school.id}`, { helloAssoLabel: nameOf(row) });
      labelled.add(school.id);
      return { outcome: 'updated', siteId: school.id };
    },
  });

  const siteId = (row: Row) => journal.get(kind, row.id);
  const parentId = (row: Row) => journal.get(kind, link(row, 'Rattaché à') ?? '');
  await importRows({
    kind: 'attachments',
    // Two schools of NocoDB may be one on the site: it is not attached to itself.
    rows: source.schools.filter((row) => siteId(row) && parentId(row) && siteId(row) !== parentId(row)),
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const id = siteId(row)!;
      const attachedToId = parentId(row)!;
      if (schools.find((school) => school.id === id)?.attachedTo?.id === attachedToId) {
        return { outcome: 'skipped', siteId: id };
      }
      await site.patch(`/api/schools/${id}`, { attachedToId });
      return { outcome: 'updated', siteId: id };
    },
  });
}
