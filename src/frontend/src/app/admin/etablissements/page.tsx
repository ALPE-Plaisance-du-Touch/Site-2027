import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { buttonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { Page, School } from '@/lib/api-types';
import { SCHOOL_STATES, SCHOOL_TYPES, labelOf } from '@/lib/labels';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';
import { SchoolState } from './SchoolState';

const PATH = '/admin/etablissements';

export const metadata: Metadata = { title: 'Établissements' };

const COLUMNS: Column<School>[] = [
  {
    header: 'Nom',
    cell: ({ id, shortName }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold">
        {shortName}
      </Link>
    ),
  },
  { header: 'Type', cell: ({ type }) => labelOf(SCHOOL_TYPES, type) },
  { header: 'Commune', cell: ({ town }) => town },
  { header: 'Rattachement', cell: ({ attachedTo }) => attachedTo?.shortName ?? 'Aucun' },
  { header: 'État', cell: ({ active }) => <SchoolState active={active} /> },
];

export default async function SchoolsPage({ searchParams }: PageProps<'/admin/etablissements'>) {
  await requireRole('EDITOR');
  const params = await searchParams;
  const filters = {
    recherche: textParam(params, 'recherche').slice(0, 120),
    type: choiceParam(params, 'type', SCHOOL_TYPES),
    etat: choiceParam(params, 'etat', SCHOOL_STATES),
  };
  const isFiltered = Object.values(filters).some(Boolean);
  const list = await readAsAccount<Page<School>>(
    withQuery('/api/schools', {
      search: filters.recherche,
      type: filters.type,
      active: filters.etat ? String(filters.etat === 'actif') : '',
      page: pageParam(params),
    }),
  );

  return (
    <>
      <PageHeader
        title="Établissements"
        summary={`${list.total} ${list.total > 1 ? 'établissements' : 'établissement'}${isFiltered ? ' pour ces filtres' : ''}`}
        action={
          <Link href={`${PATH}/nouveau`} className={buttonClasses({ size: 'lg' })}>
            Nouvel établissement
          </Link>
        }
      />
      <FilterBar path={PATH} isFiltered={isFiltered}>
        <Input
          label="Nom ou commune"
          name="recherche"
          type="search"
          defaultValue={filters.recherche}
          maxLength={120}
        />
        <Select
          label="Type"
          name="type"
          placeholder="Tous les types"
          options={SCHOOL_TYPES}
          defaultValue={filters.type}
        />
        <Select
          label="État"
          name="etat"
          placeholder="Tous les états"
          options={SCHOOL_STATES}
          defaultValue={filters.etat}
        />
      </FilterBar>
      <DataTable
        caption="Établissements"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucun établissement à afficher."
      />
      <Pagination list={list} path={PATH} filters={filters} />
    </>
  );
}
