import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteMedia } from '../../actions';
import { PATH, readMedia } from '../../read';

export const metadata: Metadata = { title: 'Supprimer un fichier' };

export default async function DeleteMediaPage({ params }: PageProps<'/admin/mediatheque/[id]/supprimer'>) {
  const { id, fileName } = await readMedia((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer ${fileName}\u00a0?`}
      action={deleteMedia.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${PATH}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        Le fichier et ses copies seront effacés, sans retour possible. Si un contenu l’utilise
        entre-temps, il sera conservé et rien ne sera modifié.
      </p>
    </ConfirmStep>
  );
}
