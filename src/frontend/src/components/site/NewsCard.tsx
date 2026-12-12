import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { cardClasses } from './Card';

interface NewsCardProps {
  title: string;
  href: string;
  /** When it was published, as the API gives it. */
  dateTime: string;
  dateLabel: string;
  lead?: string | null;
  /** The action or school it is about, first one only. */
  category?: string;
  /** The cover image, at 16:9; a plain surface without one. */
  image?: ReactNode;
  headingLevel?: 2 | 3;
}

/** An article in a list: cover, category, date, title and lead, one link. */
export function NewsCard({ title, href, dateTime, dateLabel, lead, category, image, headingLevel = 2 }: NewsCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className={`${cardClasses({ interactive: true })} flex flex-col gap-3 p-5`}>
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-brand-soft [&_img]:h-full [&_img]:w-full [&_img]:object-cover">
        {image}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {category ? <Badge tone="info">{category}</Badge> : null}
        <time dateTime={dateTime} className="text-sm font-bold text-muted">
          {dateLabel}
        </time>
      </div>
      <Heading className="text-xl wrap-anywhere">{title}</Heading>
      {lead ? <p className="m-0 line-clamp-2 leading-normal">{lead}</p> : null}
      <Link href={href} className="mt-auto inline-block py-2 font-bold">
        Lire l’article<span className="sr-only"> : {title}</span> →
      </Link>
    </article>
  );
}
