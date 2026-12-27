import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationPanel } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import { formatEventDates } from '@/lib/dates';
import { imageChoices, readLibrary } from '@/lib/library';
import { idsParam } from '@/lib/query';
import { mediaIdsOf, toMarkdown } from '@/lib/rich-content';
import { categoryChoices } from '../../actualites/read';
import { EventForm } from '../EventForm';
import { VisibilityBadge } from '../VisibilityBadge';
import { publishEvent, unpublishEvent, updateEvent } from '../actions';
import { SCREEN, bodyOf, formValuesOf, readEvent, readPlaces } from '../read';

type Props = PageProps<'/admin/agenda/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readEvent((await params).id)).title };
}

export default async function EditEventPage({ params, searchParams }: Props) {
  const event = await readEvent((await params).id);
  const body = bodyOf(event);
  const [library, categories, places] = await Promise.all([
    readLibrary([event.imageId, ...mediaIdsOf(body)]),
    categoryChoices(),
    readPlaces(),
  ]);
  const key = encodeURIComponent(event.id);

  return (
    <>
      <PageHeader
        title={event.title}
        back={{ href: SCREEN, label: 'Agenda' }}
        summary={
          <>
            <VisibilityBadge visibility={event.visibility} /> {formatEventDates(event)}, année {event.schoolYear}.
          </>
        }
      />
      <EventForm
        // A new form after each change by hand, so that it starts from what is stored.
        key={event.updatedAt}
        action={updateEvent.bind(null, event.id)}
        initial={formValuesOf(event)}
        body={body}
        markdown={toMarkdown(body)}
        library={library}
        images={imageChoices(library)}
        places={places.map(({ id, name }) => [id, name])}
        categories={categories}
        autosave={event.status === 'DRAFT'}
        submitLabel="Enregistrer"
        publication={
          <PublicationPanel
            status={event.status}
            publishedAt={event.publishedAt}
            publish={publishEvent.bind(null, event.id)}
            unpublish={unpublishEvent.bind(null, event.id)}
            previewHref={`${SCREEN}/${key}/apercu`}
            missingAltText={idsParam(await searchParams, 'fichiers')}
            missingTranscript={idsParam(await searchParams, 'enregistrements')}
          />
        }
      />
      <section aria-labelledby="delete-title" className="flex max-w-narrow flex-col gap-3">
        <h2 id="delete-title" className="text-xl">
          Supprimer
        </h2>
        <Link href={`${SCREEN}/${key}/supprimer`} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
          Supprimer l’événement
        </Link>
      </section>
    </>
  );
}
