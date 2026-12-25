import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { requireAccount } from '@/lib/session';
import { endMandate } from '../../actions';
import { nameOf, readMandate } from '../../read';

export const metadata: Metadata = { title: 'Mettre fin à un mandat' };

export default async function EndMandatePage({ params }: PageProps<'/admin/mandats/[id]/fin'>) {
  const mandate = await readMandate((await params).id);
  const account = await requireAccount();
  const { id, schoolYear, guardian } = mandate;
  // An administrator keeps every screen whatever happens.
  const losesAccess =
    mandate.body === 'BUREAU' &&
    account.role !== 'ADMIN' &&
    guardian !== null &&
    guardian.id === account.guardianId;

  return (
    <ConfirmStep
      title={`Mettre fin au mandat de ${nameOf(guardian)}\u00a0?`}
      action={endMandate.bind(null, { id, schoolYearId: schoolYear.id })}
      actionLabel="Mettre fin maintenant"
      cancelHref={`/admin/mandats/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        {labelOf(FUNCTIONS, mandate.function)}, {schoolYear.label}&nbsp;: le mandat s’arrête dès
        maintenant et reste dans l’archive. Cela ne peut pas être annulé&nbsp;: il faudrait ajouter un
        nouveau mandat.
      </p>
      {losesAccess ? (
        <p className="m-0 font-bold">
          C’est votre propre mandat&nbsp;: sauf autre mandat du bureau, vous perdrez aussitôt l’accès
          aux écrans de gestion.
        </p>
      ) : null}
    </ConfirmStep>
  );
}
