import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deletePerson } from '../../../actions';
import { readGuardian } from '../../../read';

export const metadata: Metadata = { title: 'Supprimer une personne' };

export default async function DeletePersonPage({
  params,
}: PageProps<'/admin/mandats/personnes/[id]/supprimer'>) {
  const person = await readGuardian((await params).id);
  const { id, firstName, lastName, mandates, isLinkedToAccount } = person;
  return (
    <ConfirmStep
      title={`Supprimer ${firstName} ${lastName}\u00a0?`}
      action={deletePerson.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`/admin/mandats/personnes/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        Son nom, son adresse et les notes de ses mandats seront effacés, sans retour possible.
        {mandates.length > 0 ? ' Ses fonctions restent dans l’archive, sans nom.' : ''}
      </p>
      {isLinkedToAccount ? (
        <p className="m-0 font-bold">
          Son compte restera, mais ne sera plus lié à personne&nbsp;: il perdra les droits du bureau.
        </p>
      ) : null}
    </ConfirmStep>
  );
}
