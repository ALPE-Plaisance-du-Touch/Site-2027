import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deletePlace } from '../../../actions';
import { PLACES, readPlace } from '../../../read';

export const metadata: Metadata = { title: 'Supprimer un lieu' };

export default async function DeletePlacePage({ params }: PageProps<'/admin/agenda/lieux/[id]/supprimer'>) {
  const place = await readPlace((await params).id);
  if (!place) redirect('/admin/introuvable');
  return (
    <ConfirmStep
      title={`Supprimer le lieu «\u00a0${place.name}\u00a0»\u00a0?`}
      action={deletePlace.bind(null, place.id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${PLACES}/${encodeURIComponent(place.id)}`}
    >
      <p className="m-0">
        Il ne sera plus proposé pour les événements. Si un événement s’y tient entre-temps, il sera
        conservé et rien ne sera modifié.
      </p>
    </ConfirmStep>
  );
}
