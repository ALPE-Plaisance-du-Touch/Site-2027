import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { buttonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { FamilySummary, Page } from '@/lib/api-types';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { MANAGERS, PATH } from './read';

export const metadata: Metadata = { title: 'Familles' };

const COLUMNS: Column<FamilySummary>[] = [
  {
    header: 'Famille',
    cell: ({ id, name }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold wrap-anywhere">
        {name}
      </Link>
    ),
  },
  {
    header: 'Parents',
    cell: ({ guardians }) =>
      guardians.length > 0 ? guardians.map(({ firstName, lastName }) => `${firstName} ${lastName}`).join(', ') : 'Aucun',
  },
  {
    header: 'Enfants',
    isCompact: true,
    cell: ({ children }) => String(children),
  },
];

export default async function FamiliesPage({ searchParams }: PageProps<'/admin/familles'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const search = textParam(params, 'recherche');
  const list = await readAsAccount<Page<FamilySummary>>(
    withQuery('/api/families', { search, page: pageParam(params), pageSize: 20 }),
  );

  return (
    <>
      <PageHeader
        title="Familles"
        summary={`${list.total} ${list.total > 1 ? 'familles' : 'famille'}${search ? ' pour cette recherche' : ''}, par nom.`}
        action={
          <Link href={`${PATH}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle famille
          </Link>
        }
      />
      <FilterBar path={PATH} isFiltered={Boolean(search)}>
        <Input
          label="Rechercher"
          name="recherche"
          hint="Nom, adresse e-mail ou téléphone d’un parent."
          defaultValue={search}
          maxLength={80}
          autoComplete="off"
        />
      </FilterBar>
      <DataTable
        caption="Familles"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty={search ? 'Aucune famille ne correspond à cette recherche.' : 'Aucune famille pour l’instant.'}
      />
      <Pagination list={list} path={PATH} filters={{ recherche: search }} unit="Familles" />
    </>
  );
}
