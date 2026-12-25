import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { deleteMandate } from '../../actions';
import { nameOf, readMandate } from '../../read';

export const metadata: Metadata = { title: 'Supprimer un mandat' };

export default async function DeleteMandatePage({
  params,
}: PageProps<'/admin/mandats/[id]/supprimer'>) {
  const mandate = await readMandate((await params).id);
  const { id, schoolYear, guardian } = mandate;
  return (
    <ConfirmStep
      title={`Supprimer le mandat de ${nameOf(guardian)}\u00a0?`}
      action={deleteMandate.bind(null, { id, schoolYearId: schoolYear.id })}
      actionLabel="Supprimer définitivement"
      cancelHref={`/admin/mandats/${encodeURIComponent(id)}`}
    >
      <p className="m-0">
        {labelOf(FUNCTIONS, mandate.function)}, {schoolYear.label}&nbsp;: le mandat sera effacé, comme
        s’il n’avait jamais existé. Si la personne a vraiment exercé la fonction, mettez plutôt fin
        au mandat.
      </p>
    </ConfirmStep>
  );
}
