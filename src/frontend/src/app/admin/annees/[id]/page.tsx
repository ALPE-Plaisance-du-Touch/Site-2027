import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { buttonClasses } from '@/components/ui/Button';
import { formatDay } from '@/lib/dates';
import { eurosForField } from '@/lib/money';
import { YearForm } from '../YearForm';
import { YearStatus } from '../YearStatus';
import { updateYear } from '../actions';
import { readYear } from './read-year';

type Props = PageProps<'/admin/annees/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Année ${(await readYear((await params).id)).label}` };
}

export default async function SchoolYearPage({ params }: Props) {
  const year = await readYear((await params).id);
  const { id, label, status, feeCents, helloAssoFormSlug } = year;
  const values = { firstYear: '', fee: eurosForField(feeCents), campaign: helloAssoFormSlug ?? '' };

  return (
    <>
      <PageHeader
        title={`Année ${label}`}
        back={{ href: '/admin/annees', label: 'Années scolaires' }}
        summary={
          <>
            <YearStatus status={status} /> Du {formatDay(year.startsOn)} au{' '}
            {formatDay(year.endsOn)}.
          </>
        }
      />

      <PanelColumns
        aside={
          <>
            <Panel title="Suppression">
              <p className="m-0">
                Pour une année créée par erreur. Une année à laquelle des mandats se rattachent reste
                dans l’archive.
              </p>
              <Link
                href={`/admin/annees/${encodeURIComponent(id)}/supprimer`}
                className={`self-start ${buttonClasses({ variant: 'outline', size: 'lg' })}`}
              >
                Supprimer l’année
              </Link>
            </Panel>
          </>
        }
      >
        <Panel title="Cotisation et campagne">
          <YearForm
            // A new form after each change, so that it starts from what is stored.
            key={[feeCents, helloAssoFormSlug].join()}
            action={updateYear.bind(null, id)}
            initial={values}
            submitLabel="Enregistrer"
          />
        </Panel>
      </PanelColumns>
    </>
  );
}
