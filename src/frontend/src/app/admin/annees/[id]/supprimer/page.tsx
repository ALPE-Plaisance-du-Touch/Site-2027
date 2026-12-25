import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteYear } from '../../actions';
import { readYear } from '../read-year';

export const metadata: Metadata = { title: 'Supprimer une année scolaire' };

export default async function DeleteSchoolYearPage({
  params,
}: PageProps<'/admin/annees/[id]/supprimer'>) {
  const { id, label } = await readYear((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer l’année ${label}\u00a0?`}
      action={deleteYear.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`/admin/annees/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        L’année sera effacée, sans retour possible. Si des mandats s’y rattachent, elle sera
        conservée et rien ne sera modifié.
      </p>
    </ConfirmStep>
  );
}
