import Link from 'next/link';
import { eventTile, formatEventDates, formatLongDay } from '@/lib/dates';
import { EVENT_TYPES, labelOf } from '@/lib/labels';
import type { ActionSummary, EventSummary, NewsSummary, PublicFiles } from '@/lib/public-types';
import { cardClasses } from './Card';
import { EventCard } from './EventCard';
import { LibraryImage } from './LibraryImage';
import { NewsCard } from './NewsCard';

// Three cards across at most, in a container of 1200 px.
const CARD_SIZES = '(min-width: 64rem) 380px, (min-width: 40rem) 50vw, 100vw';

/** News items as cards, latest first, as the API orders them. */
export function NewsCards({
  items,
  files,
  headingLevel = 3,
  eagerFirst = false,
}: {
  items: NewsSummary[];
  files: PublicFiles;
  headingLevel?: 2 | 3;
  /** At the top of its page: the first cover is its largest element. */
  eagerFirst?: boolean;
}) {
  return (
    <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((news, index) => {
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
              image={cover ? <LibraryImage file={cover} sizes={CARD_SIZES} decorative priority={eagerFirst && index === 0} /> : undefined}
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

/** The actions as cards, in their order. */
export function ActionCards({
  items,
  files,
  headingLevel = 2,
  eagerFirst = false,
}: {
  items: ActionSummary[];
  files: PublicFiles;
  headingLevel?: 2 | 3;
  /** At the top of its page: the first image is its largest element. */
  eagerFirst?: boolean;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ id, name, slug, summary, imageId }, index) => {
        const image = imageId ? files[imageId] : undefined;
        return (
          <li key={id} className={`${cardClasses({ interactive: true })} flex flex-col gap-3 p-5`}>
            {image ? (
              <div className="aspect-video overflow-hidden rounded-md [&_img]:h-full [&_img]:object-cover">
                <LibraryImage file={image} sizes={CARD_SIZES} decorative priority={eagerFirst && index === 0} />
              </div>
            ) : null}
            <Heading className="text-xl wrap-anywhere">{name}</Heading>
            <p className="m-0 leading-normal">{summary}</p>
            <Link href={`/actions/${slug}`} className="mt-auto inline-block py-2 font-bold">
              Découvrir l’action<span className="sr-only"> : {name}</span> →
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
