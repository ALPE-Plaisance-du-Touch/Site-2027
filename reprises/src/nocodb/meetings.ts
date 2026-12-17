import { importRows } from '../journal.ts';
import { bySlug, save, type Stored } from '../wordpress/site-api.ts';
import { choice, type Context } from './context.ts';
import { day, links, text, type Row } from './read.ts';

const MAX_TITLE = 200;
/** What the site takes in one call. */
const MAX_PEOPLE = 500;

const TYPE = {
  AG: 'GENERAL_MEETING',
  Réunion: 'MEETING',
  'Forum des métiers': 'CAREERS_FORUM',
  Bourse: 'CLOTHES_SALE',
  Autre: 'OTHER',
} as const;

/** The meetings, as internal events, then who came to each among the people kept. */
export async function importMeetings({ source, site, journal, report, now }: Context): Promise<void> {
  const kind = 'meetings';
  const rows = source.meetings.filter((row) => {
    if (day(row, 'Date')) return true;
    report.leave(kind, 'no date');
    report.list(kind, row.id, 'no date: left out');
    return false;
  });
  const [past, upcoming] = [
    await site.listAll<Stored>('/api/events', { when: 'past', visibility: 'INTERNAL' }),
    await site.listAll<Stored>('/api/events', { when: 'upcoming', visibility: 'INTERNAL' }),
  ];
  const existing = bySlug([...past, ...upcoming]);

  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: (row) => {
      const date = day(row, 'Date')!;
      const slug = `interne-${date}-${row.id}`;
      const type = choice(row, 'Type', TYPE) ?? 'OTHER';
      const title = text(row, 'Titre', MAX_TITLE) ?? text(row, 'Type') ?? 'Réunion';
      // Never later than now, which would schedule it instead.
      const publishedAt = new Date(Math.min(Date.parse(date), now.getTime())).toISOString();
      const body = { title, slug, allDay: true, startsAt: date, type, visibility: 'INTERNAL' };
      return save(site, '/api/events', existing.get(slug), body, publishedAt);
    },
  });

  const presentAt = (row: Row) => {
    const ids = links(row, 'Présents').map((id) => journal.get('people', id));
    return [...new Set(ids.filter((id): id is string => id !== undefined))];
  };
  await importRows({
    kind: 'attendance',
    rows: rows.filter((row) => journal.get(kind, row.id) && links(row, 'Présents').length > 0),
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const id = journal.get(kind, row.id)!;
      const present = presentAt(row);
      const left = links(row, 'Présents').length - present.length;
      if (left > 0) report.list('attendance', row.id, `${left} of those present are not imported`);
      for (let from = 0; from < present.length; from += MAX_PEOPLE) {
        await site.post(`/api/attendance/events/${id}`, { present: present.slice(from, from + MAX_PEOPLE), absent: [] });
      }
      return { outcome: present.length > 0 ? 'updated' : 'skipped', siteId: id };
    },
  });
}
