import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deletePage } from '../../actions';
import { SCREEN, readPage } from '../../read';

export const metadata: Metadata = { title: 'Supprimer une page' };

export default async function DeletePagePage({ params }: PageProps<'/admin/pages/[id]/supprimer'>) {
  const { id, title } = await readPage((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer la page «\u00a0${title}\u00a0»\u00a0?`}
      action={deletePage.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${SCREEN}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        La page sera effacée, sans retour possible, et son adresse ne mènera plus nulle part. Ses
        fichiers restent dans la médiathèque. Si elle a des sous-pages, elle sera conservée et rien
        ne sera modifié.
      </p>
    </ConfirmStep>
  );
}
