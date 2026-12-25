import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteRedirect } from '../../actions';
import { SCREEN, readRedirect } from '../../read';

export const metadata: Metadata = { title: 'Supprimer une redirection' };

export default async function DeleteRedirectPage({ params }: PageProps<'/admin/redirections/[id]/supprimer'>) {
  const redirect = await readRedirect((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer la redirection de «\u00a0${redirect.source}\u00a0»\u00a0?`}
      action={deleteRedirect.bind(null, redirect.id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`${SCREEN}/${encodeURIComponent(redirect.id)}`}
    >
      <p className="m-0">
        Cette ancienne adresse ne mènera plus nulle part&nbsp;: un visiteur ou un moteur de recherche qui la
        suit arrivera sur la page «&nbsp;introuvable&nbsp;».
      </p>
    </ConfirmStep>
  );
}
