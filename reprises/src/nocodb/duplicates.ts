import { importRows } from '../journal.ts';
import type { Context } from './context.ts';
import { links, text, type Row } from './read.ts';

const DIFFERENT_PEOPLE = 'Ne pas fusionner';
const MIN_RECORDS = 2;
/** What the site takes in one group. */
const MAX_RECORDS = 20;

/**
 * The groups a person judged to be different people, so that the site's detection never merges
 * them. The others, waiting or already merged, are left to that detection.
 */
export async function importDuplicates({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'duplicates';
  const recordsOf = (row: Row) => {
    const ids = links(row, 'Fiches').map((id) => journal.get('people', id));
    return [...new Set(ids.filter((id): id is string => id !== undefined))];
  };
  const rows = source.duplicates.filter((row) => {
    if (text(row, 'Décision') !== DIFFERENT_PEOPLE) {
      report.leave(kind, 'not decided as different people: left to the detection');
      return false;
    }
    const { length } = recordsOf(row);
    if (length >= MIN_RECORDS && length <= MAX_RECORDS) return true;
    const reason = length < MIN_RECORDS ? 'fewer than two of its records are imported' : 'too many records for one group';
    report.leave(kind, reason);
    if (length > MAX_RECORDS) report.list(kind, row.id, reason);
    return false;
  });
  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const { id } = await site.post<{ id: string }>('/api/duplicates/dismissed', { guardianIds: recordsOf(row) });
      return { outcome: 'created', siteId: id };
    },
  });
}
