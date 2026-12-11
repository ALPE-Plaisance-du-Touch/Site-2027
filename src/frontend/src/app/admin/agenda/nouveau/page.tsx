import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { imageChoices, readLibrary } from '@/lib/library';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { requireRole } from '@/lib/session';
import { categoryChoices } from '../../actualites/read';
import { EventForm } from '../EventForm';
import { createEvent } from '../actions';
import { SCREEN, formValuesOf, readPlaces } from '../read';

export const metadata: Metadata = { title: 'Nouvel événement' };

export default async function NewEventPage() {
  await requireRole('EDITOR');
  const [library, categories, places] = await Promise.all([readLibrary(), categoryChoices(), readPlaces()]);
  return (
    <>
      <PageHeader title="Nouvel événement" back={{ href: SCREEN, label: 'Agenda' }} summary="Il reste un brouillon jusqu’à sa publication." />
      <EventForm
        action={createEvent}
        initial={formValuesOf()}
        body={EMPTY_CONTENT}
        markdown=""
        library={library}
        images={imageChoices(library)}
        places={places.map(({ id, name }) => [id, name])}
        categories={categories}
        autosave={false}
        submitLabel="Créer l’événement"
      />
    </>
  );
}
