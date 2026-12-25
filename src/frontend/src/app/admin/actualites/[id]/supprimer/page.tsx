import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteNews } from '../../actions';
import { SCREEN, readNews } from '../../read';

export const metadata: Metadata = { title: 'Supprimer une actualité' };

export default async function DeleteNewsPage({ params }: PageProps<'/admin/actualites/[id]/supprimer'>) {
  const { id, title } = await readNews((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer l’actualité «\u00a0${title}\u00a0»\u00a0?`}
      action={deleteNews.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${SCREEN}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        L’actualité sera effacée, sans retour possible, et son adresse ne mènera plus nulle part.
        Ses fichiers restent dans la médiathèque.
      </p>
    </ConfirmStep>
  );
}
