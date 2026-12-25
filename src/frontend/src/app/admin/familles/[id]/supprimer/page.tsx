import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteFamily } from '../../actions';
import { PATH, readFamily } from '../../read';

export const metadata: Metadata = { title: 'Supprimer une famille' };

export default async function DeleteFamilyPage({ params }: PageProps<'/admin/familles/[id]/supprimer'>) {
  const { id, name, children, guardians } = await readFamily((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer la famille ${name}\u00a0?`}
      action={deleteFamily.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${PATH}/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        La famille, ses notes et {children.length > 1 ? `ses ${children.length} enfants` : children.length === 1 ? 'son enfant' : 'ses enfants'} seront effacés, sans retour possible.
        {guardians.length > 0 ? ' Ses parents restent connus, sans famille, avec leurs mandats.' : ''}
      </p>
    </ConfirmStep>
  );
}
