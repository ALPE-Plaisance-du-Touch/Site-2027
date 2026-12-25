import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { buttonClasses } from '@/components/ui/Button';
import { formatDay } from '@/lib/dates';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { MandateForm } from '../MandateForm';
import { updateMandate } from '../actions';
import { nameOf, photoChoices, readMandate, schoolChoices, teamPath } from '../read';

type Props = PageProps<'/admin/mandats/[id]'>;

const SECONDARY = buttonClasses({ variant: 'outline', size: 'lg' });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mandate = await readMandate((await params).id);
  return { title: `${labelOf(FUNCTIONS, mandate.function)}, ${mandate.schoolYear.label}` };
}

export default async function MandatePage({ params }: Props) {
  const mandate = await readMandate((await params).id);
  const { id, schoolYear, guardian, endedAt } = mandate;
  const path = `/admin/mandats/${encodeURIComponent(id)}`;
  const values = {
    guardianId: '',
    firstName: '',
    lastName: '',
    email: '',
    function: mandate.function,
    body: mandate.body,
    schoolId: mandate.school?.id ?? '',
    functionEmail: mandate.functionEmail ?? '',
    displayConsent: mandate.displayConsentAt ? 'on' : '',
    photoId: mandate.photoId ?? '',
    notes: mandate.notes ?? '',
  };
  const images = await photoChoices(mandate.photoId);

  return (
    <>
      <PageHeader
        title={`${labelOf(FUNCTIONS, mandate.function)}, ${schoolYear.label}`}
        back={{ href: teamPath(schoolYear.id), label: `Équipe ${schoolYear.label}` }}
        summary={
          <>
            {guardian ? (
              <Link href={`/admin/mandats/personnes/${encodeURIComponent(guardian.id)}`}>
                {nameOf(guardian)}
              </Link>
            ) : (
              nameOf(guardian)
            )}
            {endedAt ? `. Mandat terminé le ${formatDay(endedAt)}.` : null}
          </>
        }
      />

      {endedAt ? (
        <Panel title="Mandat terminé">
          <p className="m-0">
            Il reste dans l’archive tel quel. Supprimez-le seulement s’il a été saisi par erreur.
          </p>
          <Link href={`${path}/supprimer`} className={`self-start ${SECONDARY}`}>
            Supprimer le mandat
          </Link>
        </Panel>
      ) : (
        <>
          <Panel>
            <p className="m-0 text-sm text-muted">
              La personne et l’année ne changent pas&nbsp;: pour une autre personne, mettez fin à ce
              mandat et ajoutez-en un.
            </p>
            <MandateForm
              key={Object.values(values).join('\u0000')}
              action={updateMandate.bind(null, { id, schoolYearId: schoolYear.id })}
              initial={values}
              schools={await schoolChoices()}
              images={images}
              submitLabel="Enregistrer"
            />
          </Panel>
          <Panel title="Fin du mandat">
            <p className="m-0">
              Quand la personne quitte sa fonction en cours d’année, mettez fin au mandat&nbsp;: il reste
              dans l’archive. Supprimez-le seulement s’il a été saisi par erreur.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={`${path}/fin`} className={SECONDARY}>
                Mettre fin au mandat
              </Link>
              <Link href={`${path}/supprimer`} className={SECONDARY}>
                Supprimer le mandat
              </Link>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
