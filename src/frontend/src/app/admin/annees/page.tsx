import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { buttonClasses } from '@/components/ui/Button';
import type { Page, SchoolYear } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { formatEuros } from '@/lib/money';
import { pageParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { YearStatus } from './YearStatus';

const PATH = '/admin/annees';

export const metadata: Metadata = { title: 'Années scolaires' };

const COLUMNS: Column<SchoolYear>[] = [
  {
    header: 'Année',
    cell: ({ id, label }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold">
        {label}
      </Link>
    ),
  },
  {
    header: 'Dates',
    cell: ({ startsOn, endsOn }) => `Du ${formatDay(startsOn)} au ${formatDay(endsOn)}`,
  },
  { header: 'État', cell: ({ status }) => <YearStatus status={status} /> },
  {
    header: 'Cotisation',
    isCompact: true,
    cell: ({ feeCents }) => (feeCents === null ? 'À fixer' : formatEuros(feeCents)),
  },
  {
    header: 'Campagne HelloAsso',
    cell: ({ helloAssoFormSlug }) => helloAssoFormSlug ?? 'Aucune',
  },
];

export default async function SchoolYearsPage({ searchParams }: PageProps<'/admin/annees'>) {
  await requireAccess('BUREAU');
  const list = await readAsAccount<Page<SchoolYear>>(
    withQuery('/api/school-years', { page: pageParam(await searchParams) }),
  );

  return (
    <>
      <PageHeader
        title="Années scolaires"
        summary={`${list.total} ${list.total > 1 ? 'années' : 'année'}, de la plus récente à la plus ancienne`}
        action={
          <Link href={`${PATH}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle année
          </Link>
        }
      />
      <DataTable
        caption="Années scolaires"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucune année scolaire pour l’instant."
      />
      <Pagination list={list} path={PATH} filters={{}} />
    </>
  );
}
