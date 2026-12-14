import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { buttonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { Page, RedirectRecord } from '@/lib/api-types';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';

const PATH = '/admin/redirections';

export const metadata: Metadata = { title: 'Redirections' };

const COLUMNS: Column<RedirectRecord>[] = [
  {
    header: 'Ancienne adresse',
    cell: ({ id, source }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold break-all">
        {source}
      </Link>
    ),
  },
  { header: 'Destination', cell: ({ target }) => <span className="break-all">{target}</span> },
  { header: 'Type', isCompact: true, cell: ({ permanent }) => (permanent ? 'Permanente' : 'Temporaire') },
];

export default async function RedirectsPage({ searchParams }: PageProps<'/admin/redirections'>) {
  await requireRole('ADMIN');
  const params = await searchParams;
  const filters = { recherche: textParam(params, 'recherche').slice(0, 200) };
  const isFiltered = Boolean(filters.recherche);
  const list = await readAsAccount<Page<RedirectRecord>>(
    withQuery('/api/redirects', { search: filters.recherche, page: pageParam(params) }),
  );

  return (
    <>
      <PageHeader
        title="Redirections"
        summary={`${list.total} ${list.total > 1 ? 'redirections' : 'redirection'}${isFiltered ? ' pour cette recherche' : ''}. Une ancienne adresse du site mène à sa nouvelle page.`}
        action={
          <Link href={`${PATH}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Ajouter une redirection
          </Link>
        }
      />
      <FilterBar path={PATH} isFiltered={isFiltered}>
        <Input
          label="Ancienne adresse ou destination"
          name="recherche"
          type="search"
          defaultValue={filters.recherche}
          maxLength={200}
        />
      </FilterBar>
      <DataTable
        caption="Redirections"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucune redirection à afficher."
      />
      <Pagination list={list} path={PATH} filters={filters} />
    </>
  );
}
