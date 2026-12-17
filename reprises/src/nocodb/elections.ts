import { importRows } from '../journal.ts';
import { byId, choice, isCandidateYearKept, NO_NAME, PAST_RETENTION, yearLookup, type Context } from './context.ts';
import { count, link, number, text, type Row } from './read.ts';

const MAX_NAME = 80;

const ROLE = { 'Tête de liste': 'HEAD_OF_LIST', Candidat: 'CANDIDATE' } as const;
const RESULT = { Non: 'NOT_ELECTED', Titulaire: 'TITULAR', Suppléant: 'SUBSTITUTE' } as const;

const COUNTS = {
  registered: 'Inscrits',
  voters: 'Votants',
  blankOrInvalid: 'Blancs ou nuls',
  seats: 'Sièges à pourvoir',
  seatsAlpe: 'Sièges ALPE',
  seatsFcpe: 'Sièges FCPE',
  seatsPeep: 'Sièges PEEP',
  seatsOther: 'Sièges autres',
} as const;

/** What NocoDB knows of a list's results; a field it lacks is left as it is on the site. */
function resultsOf(row: Row): Record<string, number | string> {
  const turnout = number(row, 'Participation saisie (%)');
  const notes = text(row, 'Notes');
  return {
    ...Object.fromEntries(
      Object.entries(COUNTS).flatMap(([field, column]) => {
        const value = count(row, column);
        return value === null ? [] : [[field, value]];
      }),
    ),
    ...(turnout !== null && turnout <= 100 && { turnoutPercent: turnout }),
    ...(notes && { notes }),
  };
}

/** The ALPE lists of every year, with their results: figures only, kept without limit. */
export async function importLists({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'lists';
  const yearOf = yearLookup(source);
  const schoolOf = (row: Row) => journal.get('schools', link(row, 'Établissement') ?? '');
  const rows = source.lists.filter((row) => {
    const problem = yearOf(row) === null ? 'no school year' : schoolOf(row) ? null : 'its school is not on the site';
    if (!problem) return true;
    report.leave(kind, problem);
    report.list(kind, row.id, problem);
    return false;
  });

  const onSite = new Map<string, string>();
  const years = new Set(rows.filter(({ id }) => journal.get(kind, id) === undefined).map((row) => yearOf(row)!));
  for (const year of years) {
    const { items } = await site.get<{ items: { id: string; school: { id: string } }[] }>(`/api/elections?year=${year}`);
    for (const { id, school } of items) onSite.set(`${year} ${school.id}`, id);
  }

  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const firstYear = yearOf(row)!;
      const schoolId = schoolOf(row)!;
      const known = onSite.get(`${firstYear} ${schoolId}`);
      if (known && journal.siteIds(kind).includes(known)) {
        // Two schools of NocoDB, one on the site: a list is the only one of its school and year.
        report.list(kind, row.id, 'second list of its school and year: its candidates join the first, its results are left out');
        return { outcome: 'skipped', siteId: known };
      }
      const id = known ?? (await site.post<{ id: string }>('/api/elections', { schoolId, firstYear })).id;
      onSite.set(`${firstYear} ${schoolId}`, id);
      const results = resultsOf(row);
      if (Object.keys(results).length > 0) await site.patch(`/api/elections/${id}`, results);
      return { outcome: known ? 'updated' : 'created', siteId: id };
    },
  });
}

/** The candidates, linked to their person. One without a person is kept a year after their list's. */
export async function importCandidates({ source, site, journal, report, now }: Context): Promise<void> {
  const kind = 'candidates';
  const yearOf = yearLookup(source);
  const lists = byId(source, 'lists');
  const people = byId(source, 'people');
  const personOf = (row: Row) => journal.get('people', link(row, 'Responsable') ?? '');

  const rows = source.candidates.filter((row) => {
    const list = lists.get(link(row, 'Liste') ?? '');
    if (!list || !journal.get('lists', list.id)) {
      report.leave(kind, 'its list is not imported');
      report.list(kind, row.id, 'its list is not imported');
      return false;
    }
    if (personOf(row) || isCandidateYearKept(yearOf(list)!, now)) return true;
    report.leave(kind, PAST_RETENTION);
    return false;
  });

  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const person = people.get(link(row, 'Responsable') ?? '');
      const nameIn = (column: string) => text(row, column, MAX_NAME) ?? (person ? text(person, column, MAX_NAME) : null);
      const firstName = nameIn('Prénom');
      const lastName = nameIn('Nom');
      if (!firstName || !lastName) report.list(kind, row.id, 'first or last name missing: written as a dash');
      const listId = journal.get('lists', link(row, 'Liste')!)!;
      const { candidates } = await site.post<{ candidates: { id: string; position: number }[] }>(
        `/api/elections/${listId}/candidates`,
        {
          firstName: firstName ?? NO_NAME,
          lastName: lastName ?? NO_NAME,
          role: choice(row, 'Rôle', ROLE) ?? 'CANDIDATE',
          result: choice(row, 'Élu', RESULT) ?? null,
          guardianId: personOf(row) ?? null,
          notes: text(row, 'Notes'),
        },
      );
      // The one just added goes at the end of the list.
      return { outcome: 'created', siteId: candidates.toSorted((a, b) => a.position - b.position).at(-1)!.id };
    },
  });
}
