import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteSchool } from '../../actions';
import { readSchool } from '../../read-schools';

export const metadata: Metadata = { title: 'Supprimer un établissement' };

export default async function DeleteSchoolPage({
  params,
}: PageProps<'/admin/etablissements/[id]/supprimer'>) {
  const { id, fullName } = await readSchool((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer ${fullName}\u00a0?`}
      action={deleteSchool.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`/admin/etablissements/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        L’établissement sera effacé, sans retour possible. Si d’autres établissements ou des
        mandats s’y rattachent, il sera conservé et rien ne sera modifié.
      </p>
    </ConfirmStep>
  );
}
