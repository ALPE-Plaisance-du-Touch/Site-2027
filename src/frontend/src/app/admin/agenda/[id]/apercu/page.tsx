import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { RichContent } from '@/components/content/RichContent';
import { Figure } from '@/components/content/blocks/Figure';
import { Callout } from '@/components/ui/Callout';
import { formatEventDates } from '@/lib/dates';
import { EVENT_TYPES, labelOf } from '@/lib/labels';
import { filesOfContent } from '@/lib/library';
import { VisibilityBadge } from '../../VisibilityBadge';
import { SCREEN, bodyOf, readEvent } from '../../read';

type Props = PageProps<'/admin/agenda/[id]/apercu'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Aperçu\u00a0: ${(await readEvent((await params).id)).title}` };
}

/** The event as it was last saved, rendered by the components of the public site. */
export default async function EventPreviewPage({ params }: Props) {
  const event = await readEvent((await params).id);
  const body = bodyOf(event);
  const files = await filesOfContent(body, [event.imageId]);
  const image = event.imageId ? files[event.imageId] : undefined;

  return (
    <>
      <Link href={`${SCREEN}/${encodeURIComponent(event.id)}`} className="self-start py-2 font-bold">
        ← Retour à l’événement
      </Link>
      <Callout tone="info" title="Aperçu de la dernière version enregistrée">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <PublicationBadge status={event.status} /> <VisibilityBadge visibility={event.visibility} />
          {event.visibility === 'INTERNAL' ? ' Il ne paraîtra pas dans l’agenda du site.' : null}
        </p>
      </Callout>
      <article className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-10">
        <p className="m-0 text-sm font-bold text-accent">
          {labelOf(EVENT_TYPES, event.type)}
          {event.action ? ` · ${event.action.name}` : ''}
        </p>
        <h1 className="text-3xl wrap-anywhere md:text-4xl">{event.title}</h1>
        <dl className="m-0 grid gap-1 text-md">
          <dt className="font-bold">Quand</dt>
          <dd className="m-0">{formatEventDates(event)}</dd>
          {event.place ? (
            <>
              <dt className="font-bold">Où</dt>
              <dd className="m-0">
                {event.place.name}, {event.place.postalAddress}
              </dd>
            </>
          ) : null}
          {event.statusNote ? (
            <>
              <dt className="font-bold">À noter</dt>
              <dd className="m-0">{event.statusNote}</dd>
            </>
          ) : null}
        </dl>
        {event.externalUrl ? (
          <p className="m-0">
            <a href={event.externalUrl} className="underline">
              S’inscrire ou en savoir plus
            </a>
          </p>
        ) : null}
        {image ? (
          <div className="max-w-narrow">
            <Figure media={image} caption={null} decorative={false} />
          </div>
        ) : null}
        <RichContent content={body} files={files} />
      </article>
    </>
  );
}
