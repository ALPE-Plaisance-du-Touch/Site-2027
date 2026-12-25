import { faCalendarPlus, faLocationDot } from '@fortawesome/free-solid-svg-icons';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { RichContent } from '@/components/content/RichContent';
import { cardClasses } from '@/components/site/Card';
import { JsonLd } from '@/components/site/JsonLd';
import { LibraryImage } from '@/components/site/LibraryImage';
import { PageHero } from '@/components/site/PageHero';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Icon } from '@/components/ui/Icon';
import { formatEventDates } from '@/lib/dates';
import { EVENT_TYPES, labelOf } from '@/lib/labels';
import { readPublic } from '@/lib/public-api';
import type { EventSummary, PublicFiles } from '@/lib/public-types';
import { isEmptyContent, type RichContent as Content } from '@/lib/rich-content';
import { absolute, publicMetadata, shareImageOf } from '@/lib/seo';
import { SITE_NAME } from '@/lib/site';

type Props = PageProps<'/agenda/[slug]'>;

type PublicEvent = EventSummary & { body: Content; externalUrl: string | null; files: PublicFiles };

const readEvent = cache((slug: string) => readPublic<PublicEvent>(`/api/public/events/${encodeURIComponent(slug)}`));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await readEvent((await params).slug);
  return publicMetadata({
    title: event.title,
    description: `${formatEventDates(event)}${event.place ? `, ${event.place.name}` : ''}.`,
    path: `/agenda/${event.slug}`,
    image: shareImageOf(event.imageId ? event.files[event.imageId] : null),
  });
}

export default async function EventPage({ params }: Props) {
  const event = await readEvent((await params).slug);
  const image = event.imageId ? event.files[event.imageId] : undefined;
  const share = shareImageOf(image);
  return (
    <>
      <JsonLd
        data={{
          '@type': 'Event',
          name: event.title,
          // A day for an all-day event, an instant otherwise, as schema.org takes both.
          startDate: event.startsAt,
          ...(event.endsAt && { endDate: event.endsAt }),
          eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
          eventStatus: 'https://schema.org/EventScheduled',
          url: absolute(`/agenda/${event.slug}`),
          ...(event.place && {
            location: { '@type': 'Place', name: event.place.name, address: event.place.postalAddress },
          }),
          ...(share && { image: absolute(share.url) }),
          ...(event.statusNote && { description: event.statusNote }),
          organizer: { '@type': 'Organization', name: SITE_NAME, url: absolute('/') },
        }}
      />
      <PageHero title={event.title} trail={[{ label: 'Agenda', href: '/agenda' }]} lead={formatEventDates(event)}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{labelOf(EVENT_TYPES, event.type)}</Badge>
          {event.action ? (
            <Link href={`/actions/${event.action.slug}`} className="text-sm font-bold">
              {event.action.name}
            </Link>
          ) : null}
        </div>
      </PageHero>

      <div className="mx-auto flex w-full max-w-page flex-col gap-10 px-gutter py-12 lg:flex-row lg:items-start">
        <article className="flex min-w-0 flex-1 flex-col gap-6">
          {event.statusNote ? <Callout tone="warning" title={event.statusNote} /> : null}
          {image ? <LibraryImage file={image} sizes="(min-width: 64rem) 760px, 100vw" priority className="rounded-lg" /> : null}
          {isEmptyContent(event.body) ? null : <RichContent content={event.body} files={event.files} />}
        </article>

        <aside aria-labelledby="pratique" className={`${cardClasses()} flex flex-col items-start gap-4 p-6 lg:w-sidebar lg:shrink-0`}>
          <h2 id="pratique" className="text-xl">
            En pratique
          </h2>
          <p className="m-0 font-bold text-strong">{formatEventDates(event)}</p>
          {event.place ? (
            <p className="m-0 flex gap-2 leading-normal">
              <Icon icon={faLocationDot} className="mt-1 h-4 text-link" />
              <span>
                <strong>{event.place.name}</strong>
                <br />
                <span className="whitespace-pre-line">{event.place.postalAddress}</span>
              </span>
            </p>
          ) : null}
          <a href={`/api/public/events/${encodeURIComponent(event.slug)}/ics`} className={buttonClasses({ variant: 'outline', size: 'lg', fullWidth: true })}>
            <Icon icon={faCalendarPlus} />
            Ajouter à l’agenda
          </a>
          {event.externalUrl ? (
            <a href={event.externalUrl} className={buttonClasses({ size: 'lg', fullWidth: true })}>
              En savoir plus
            </a>
          ) : null}
        </aside>
      </div>
    </>
  );
}
