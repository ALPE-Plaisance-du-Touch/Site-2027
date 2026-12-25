import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteEvent } from '../../actions';
import { SCREEN, readEvent } from '../../read';

export const metadata: Metadata = { title: 'Supprimer un événement' };

export default async function DeleteEventPage({ params }: PageProps<'/admin/agenda/[id]/supprimer'>) {
  const { id, title } = await readEvent((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer l’événement «\u00a0${title}\u00a0»\u00a0?`}
      action={deleteEvent.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${SCREEN}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        L’événement sera effacé de l’agenda, sans retour possible. Son lieu reste dans la liste des
        lieux, ses fichiers dans la médiathèque.
      </p>
    </ConfirmStep>
  );
}
