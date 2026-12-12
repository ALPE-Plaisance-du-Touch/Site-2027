import { eventTile, formatEventDates, formatLongDay } from '@/lib/dates';
import { EVENT_TYPES, labelOf } from '@/lib/labels';
import type { EventSummary, NewsSummary, PublicFiles } from '@/lib/public-types';
import { EventCard } from './EventCard';
import { LibraryImage } from './LibraryImage';
import { NewsCard } from './NewsCard';

// Three cards across at most, in a container of 1200 px.
const CARD_SIZES = '(min-width: 64rem) 380px, (min-width: 40rem) 50vw, 100vw';

/** News items as cards, latest first, as the API orders them. */
export function NewsCards({ items, files, headingLevel = 3 }: { items: NewsSummary[]; files: PublicFiles; headingLevel?: 2 | 3 }) {
  return (
    <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((news) => {
        const cover = news.coverImageId ? files[news.coverImageId] : undefined;
        return (
          <li key={news.id} className="flex [&>article]:flex-1">
            <NewsCard
              title={news.title}
              href={`/actualites/${news.slug}`}
              dateTime={news.publishedAt}
              dateLabel={formatLongDay(news.publishedAt)}
              lead={news.lead}
              category={news.actions[0]?.name ?? news.schools[0]?.shortName}
              image={cover ? <LibraryImage file={cover} sizes={CARD_SIZES} decorative /> : undefined}
              headingLevel={headingLevel}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Events in the order of the API: soonest first, or latest first for past ones. */
export function EventCards({ items, headingLevel = 3 }: { items: EventSummary[]; headingLevel?: 2 | 3 | 4 }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {items.map((event) => (
        <li key={event.id}>
          <EventCard
            title={event.title}
            href={`/agenda/${event.slug}`}
            dateTime={event.startsAt}
            {...eventTile(event)}
            when={formatEventDates(event)}
            place={event.place?.name}
            category={event.action?.name ?? labelOf(EVENT_TYPES, event.type)}
            excerpt={event.statusNote}
            headingLevel={headingLevel}
          />
        </li>
      ))}
    </ul>
  );
}
