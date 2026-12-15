import { importRows } from '../journal.ts';
import { plainText, type WpEvent, type WpVenue } from './read.ts';
import { bySlug, importBody, NO_ALT_TEXT, save, utc, type Context, type Stored } from './site-api.ts';
import { ACTIONS } from './tables.ts';

const letters = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The venues, matched by name with the places the site already has. */
export async function importPlaces({ source, site, journal, report }: Context): Promise<void> {
  const { items } = await site.get<{ items: { id: string; name: string }[] }>('/api/places');
  const existing = new Map(items.map((place) => [letters(place.name), place]));
  await importRows<WpVenue>({
    kind: 'places',
    rows: source.venues,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (venue) => {
      const name = plainText(venue.venue).slice(0, 120);
      const town = [venue.zip, venue.city].filter(Boolean).join(' ');
      const postalAddress = plainText([venue.address, town].filter(Boolean).join(', ')).slice(0, 300);
      const known = existing.get(letters(name));
      if (known) {
        if (postalAddress) await site.patch(`/api/places/${known.id}`, { postalAddress });
        return { outcome: 'updated', siteId: known.id };
      }
      const { id } = await site.post<{ id: string }>('/api/places', { name, postalAddress: postalAddress || 'Plaisance du Touch' });
      return { outcome: 'created', siteId: id };
    },
  });
}

/** The type from the category, else from the title: most events of the WordPress have none. */
export function kindOf(event: Pick<WpEvent, 'title' | 'categories'>): { type: string; action: string | null } {
  const slugs = event.categories.map(({ slug }) => slug);
  const title = letters(plainText(event.title));
  const action = ACTIONS.find(({ eventCategories }) => eventCategories.some((slug) => slugs.includes(slug)))?.slug ?? null;
  if (action === 'bourse-aux-vetements' || /\bbourse\b/.test(title)) {
    return { type: 'CLOTHES_SALE', action: 'bourse-aux-vetements' };
  }
  if (action === 'forum-des-metiers' || /\b(?:forum|nocturne) des metiers\b/.test(title)) {
    return { type: 'CAREERS_FORUM', action: 'forum-des-metiers' };
  }
  if (/\bassemblee generale\b/.test(title)) return { type: 'GENERAL_MEETING', action };
  if (/\breunion\b/.test(title)) return { type: 'MEETING', action };
  return { type: 'OTHER', action };
}

type Dates = Pick<WpEvent, 'all_day' | 'start_date' | 'end_date' | 'utc_start_date' | 'utc_end_date'>;

/** Days for an all-day event, instants otherwise; no end when it is the start. */
export function datesOf(event: Dates): { allDay: boolean; startsAt: string; endsAt: string | null } {
  const [startsAt, endsAt] = event.all_day
    ? [event.start_date.slice(0, 10), event.end_date.slice(0, 10)]
    : [utc(event.utc_start_date), utc(event.utc_end_date)];
  return { allDay: event.all_day, startsAt, endsAt: endsAt > startsAt ? endsAt : null };
}

export async function importEvents(context: Context): Promise<void> {
  const { source, site, journal, report, media } = context;
  const kind = 'events';
  const existing = bySlug([
    ...(await site.listAll<Stored>('/api/events', { when: 'past' })),
    ...(await site.listAll<Stored>('/api/events', { when: 'upcoming' })),
  ]);
  const actions = bySlug((await site.get<{ items: Stored[] }>('/api/actions')).items);

  await importRows<WpEvent>({
    kind,
    rows: source.events,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (event) => {
      const { content, lacksAltText } = await importBody(context, kind, event.id, event.description);
      const image = event.image ? await media.copy(event.image.id, kind, event.id) : null;
      const imageId = image?.imageId ?? null;
      const isDraft = lacksAltText || (event.image !== false && imageId !== null && !media.hasAltText(event.image.id));
      if (isDraft) report.list(kind, event.id, NO_ALT_TEXT);
      const { type, action } = kindOf(event);
      const externalUrl = event.website && /^https:\/\/\S{1,490}$/.test(event.website) ? event.website : null;
      if (event.website && !externalUrl) report.list(kind, event.id, 'website left out: not https');

      const body = {
        title: plainText(event.title).slice(0, 200),
        slug: event.slug,
        ...datesOf(event),
        type,
        placeId: Array.isArray(event.venue) ? null : (journal.get('places', event.venue.id) ?? null),
        actionId: (action && actions.get(action)?.id) || null,
        body: content,
        imageId,
        visibility: 'PUBLIC',
        externalUrl,
      };
      return save(site, '/api/events', existing.get(event.slug), body, isDraft ? null : utc(event.date_utc));
    },
  });
}
