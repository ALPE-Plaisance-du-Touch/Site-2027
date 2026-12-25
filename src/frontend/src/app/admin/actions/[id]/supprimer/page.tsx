import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteAction } from '../../actions';
import { SCREEN, readAction } from '../../read';

export const metadata: Metadata = { title: 'Supprimer une action' };

export default async function DeleteActionPage({ params }: PageProps<'/admin/actions/[id]/supprimer'>) {
  const { id, name } = await readAction((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer l’action «\u00a0${name}\u00a0»\u00a0?`}
      action={deleteAction.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${SCREEN}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        L’action sera effacée, sans retour possible, et sa page ne mènera plus nulle part. Ses
        actualités et ses événements restent, sans cette catégorie&nbsp;; ses fichiers restent dans la
        médiathèque.
      </p>
    </ConfirmStep>
  );
}
