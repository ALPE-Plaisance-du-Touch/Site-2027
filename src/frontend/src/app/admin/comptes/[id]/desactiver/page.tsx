import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { disableAccount } from '../../actions';
import { readAccount } from '../read-account';

export const metadata: Metadata = { title: 'Désactiver un compte' };

export default async function DisableAccountPage({
  params,
}: PageProps<'/admin/comptes/[id]/desactiver'>) {
  const { id, name, email } = await readAccount((await params).id);
  return (
    <ConfirmStep
      title={`Désactiver le compte de ${name}\u00a0?`}
      action={disableAccount.bind(null, id)}
      actionLabel="Désactiver"
      cancelHref={`/admin/comptes/${encodeURIComponent(id)}`}
    >
      <p className="m-0 wrap-anywhere">
        L’adresse <strong>{email}</strong> ne permettra plus de se connecter, et les sessions
        ouvertes seront fermées. Les jetons d’API de ce compte seront révoqués pour de bon, même si
        vous le réactivez plus tard.
      </p>
    </ConfirmStep>
  );
}
