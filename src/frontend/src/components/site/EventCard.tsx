import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { cardClasses } from './Card';

interface EventCardProps {
  title: string;
  href: string;
  /** The first day, as the API gives it. */
  dateTime: string;
  /** Day of the month and short month, for the tile. */
  day: string;
  month: string;
  /** Dates and hours in words. */
  when: string;
  place?: string | null;
  category?: string;
  excerpt?: string | null;
  headingLevel?: 2 | 3 | 4;
}

/** A date of the agenda: a tile with the day, then what, when and where. */
export function EventCard({ title, href, dateTime, day, month, when, place, category, excerpt, headingLevel = 3 }: EventCardProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <article className={`${cardClasses()} flex flex-wrap items-start gap-5 p-5`}>
      {/* The full date is in the text: the tile repeats it for the eye. */}
      <time
        dateTime={dateTime}
        aria-hidden="true"
        className="flex w-20 shrink-0 flex-col items-center gap-1 rounded-md bg-inverse py-2 text-on-brand"
      >
        <span className="font-display text-3xl leading-tight font-extrabold">{day}</span>
        <span className="font-heading text-xs font-bold tracking-wide uppercase">{month}</span>
      </time>
      <div className="flex min-w-0 flex-1 basis-sidebar flex-col items-start gap-2">
        {category ? <Badge tone="info">{category}</Badge> : null}
        <Heading className="text-xl wrap-anywhere">
          <Link href={href} className="inline-block py-1">
            {title}
          </Link>
        </Heading>
        <p className="m-0 leading-normal text-strong">
          <strong>{when}</strong>
          {place ? ` · ${place}` : null}
        </p>
        {excerpt ? <p className="m-0 leading-normal">{excerpt}</p> : null}
      </div>
    </article>
  );
}
