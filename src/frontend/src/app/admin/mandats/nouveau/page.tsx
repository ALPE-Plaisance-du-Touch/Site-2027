import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { MandateForm } from '../MandateForm';
import { createMandate } from '../actions';
import { chosenYear, peopleChoices, photoChoices, schoolChoices, teamPath } from '../read';

export const metadata: Metadata = { title: 'Nouveau mandat' };

export default async function NewMandatePage({
  searchParams,
}: PageProps<'/admin/mandats/nouveau'>) {
  const year = await chosenYear(await searchParams);
  if (!year) redirect('/admin/mandats');
  const [people, schools, images] = await Promise.all([peopleChoices(), schoolChoices(), photoChoices()]);

  return (
    <>
      <PageHeader
        title={`Nouveau mandat ${year.label}`}
        back={{ href: teamPath(year.id), label: `Équipe ${year.label}` }}
      />
      <Panel>
        <MandateForm
          action={createMandate.bind(null, year.id)}
          people={people}
          schools={schools}
          images={images}
          submitLabel="Ajouter le mandat"
        />
      </Panel>
    </>
  );
}
