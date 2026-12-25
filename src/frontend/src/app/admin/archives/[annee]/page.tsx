import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DataTable } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import type { AnnualArchive, ArchiveCount } from '@/lib/api-types';
import { currentSchoolYear, formatDay } from '@/lib/dates';
import { eurosForField, formatEuros } from '@/lib/money';
import { readAsAccount, requireAccess } from '@/lib/session';
import { typeArchive } from '../actions';
import { ArchiveForm } from '../ArchiveForm';
import { BREAKDOWNS, PATH, labelOfKey } from '../read';

type Props = PageProps<'/admin/archives/[annee]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const year = Number((await params).annee);
  return { title: `Archive ${year}-${year + 1}` };
}

const asLines = (counts: ArchiveCount[], codes?: Map<string, string>) => counts.map(({ key, count }) => `${labelOfKey(key, codes)}\u00a0: ${count}`).join('\n');

export default async function ArchivePage({ params }: Props) {
  await requireAccess('BUREAU');
  const year = Number((await params).annee);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) redirect('/introuvable');
  const { items } = await readAsAccount<{ items: { firstYear: number }[] }>('/api/archives');
  const archive = items.some(({ firstYear }) => firstYear === year) ? await readAsAccount<AnnualArchive>(`/api/archives/${year}`) : null;
  const isPast = year < Number(currentSchoolYear().slice(0, 4));
  const label = `${year}-${year + 1}`;
  const counts = archive?.counts;

  return (
    <>
      <PageHeader
        title={`Archive ${label}`}
        back={{ href: PATH, label: 'Archive annuelle' }}
        summary={
          archive
            ? `${archive.origin === 'GENERATED' ? 'Générée' : 'Saisie'} le ${formatDay(archive.generatedAt)}. Des décomptes seulement\u00a0: moins de 5, ils sont regroupés dans «\u00a0Autres\u00a0».`
            : isPast
              ? 'Aucune archive pour cette année\u00a0: saisissez-la à partir des chiffres de l’association.'
              : 'Cette année n’est pas terminée\u00a0: le site générera son archive le 25 juin.'
        }
      />
      {counts ? (
        <>
          <Panel title="L’année en bref">
            <p className="m-0">
              {counts.memberFamilies} familles adhérentes · cotisations {formatEuros(counts.feesCents)} · dons {formatEuros(counts.donationsCents)}.
            </p>
          </Panel>
          <div className="grid gap-6 lg:grid-cols-2">
            {BREAKDOWNS.filter(({ name }) => counts[name].length > 0).map(({ name, title, codes }) => (
              <div key={name} className="flex min-w-0 flex-col gap-3">
                <h2 className="text-lg">{title}</h2>
                <DataTable
                  caption={title}
                  columns={[
                    { header: 'Valeur', cell: ({ key }) => labelOfKey(key, codes) },
                    { header: 'Nombre', isCompact: true, cell: ({ count }) => String(count) },
                  ]}
                  rows={counts[name]}
                  rowKey={({ key }) => key}
                  empty="Rien."
                />
              </div>
            ))}
          </div>
        </>
      ) : null}
      {isPast && archive?.origin !== 'GENERATED' ? (
        <Panel title={archive ? 'Corriger la saisie' : 'Saisir l’archive'}>
          <ArchiveForm
            action={typeArchive.bind(null, year)}
            breakdowns={BREAKDOWNS.map(({ name, title }) => ({ name, title }))}
            initial={{
              memberFamilies: counts ? String(counts.memberFamilies) : '',
              fees: counts ? eurosForField(counts.feesCents) : '',
              donations: counts ? eurosForField(counts.donationsCents) : '',
              ...Object.fromEntries(BREAKDOWNS.map(({ name, codes }) => [name, counts ? asLines(counts[name], codes) : ''])),
            }}
          />
        </Panel>
      ) : null}
    </>
  );
}
