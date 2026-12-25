import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { deleteAccount } from '../../actions';
import { readAccount } from '../read-account';

export const metadata: Metadata = { title: 'Supprimer un compte' };

export default async function DeleteAccountPage({
  params,
}: PageProps<'/admin/comptes/[id]/supprimer'>) {
  const { id, name, email } = await readAccount((await params).id);
  return (
    <ConfirmStep
      title={`Supprimer le compte de ${name}\u00a0?`}
      action={deleteAccount.bind(null, id)}
      actionLabel="Supprimer définitivement"
      cancelHref={`/admin/comptes/${encodeURIComponent(id)}`}
    >
      <p className="m-0 wrap-anywhere">
        Le compte <strong>{email}</strong> sera effacé, sans retour possible. Ses actions resteront
        dans le journal d’audit, sans son nom.
      </p>
    </ConfirmStep>
  );
}
