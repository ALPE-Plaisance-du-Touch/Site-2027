import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { Account, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { ACCOUNT_STATUSES, ROLES, labelOf } from '@/lib/labels';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';

const PATH = '/admin/comptes';

export const metadata: Metadata = { title: 'Comptes' };

const COLUMNS: Column<Account>[] = [
  {
    header: 'Nom',
    cell: ({ id, name }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold">
        {name}
      </Link>
    ),
  },
  { header: 'Adresse e-mail', cell: ({ email }) => email },
  { header: 'Rôle', cell: ({ role }) => labelOf(ROLES, role) },
  {
    header: 'État',
    cell: ({ status }) => (
      <Badge tone={status === 'active' ? 'success' : 'neutral'}>
        {labelOf(ACCOUNT_STATUSES, status)}
      </Badge>
    ),
  },
  {
    header: 'Dernière connexion',
    isCompact: true,
    cell: ({ lastLoginAt }) => (lastLoginAt ? formatDay(lastLoginAt) : 'Jamais'),
  },
];

export default async function AccountsPage({ searchParams }: PageProps<'/admin/comptes'>) {
  await requireRole('ADMIN');
  const params = await searchParams;
  const filters = {
    recherche: textParam(params, 'recherche').slice(0, 120),
    role: choiceParam(params, 'role', ROLES),
    etat: choiceParam(params, 'etat', ACCOUNT_STATUSES),
  };
  const isFiltered = Object.values(filters).some(Boolean);
  const list = await readAsAccount<Page<Account>>(
    withQuery('/api/accounts', {
      search: filters.recherche,
      role: filters.role,
      status: filters.etat,
      page: pageParam(params),
    }),
  );

  return (
    <>
      <PageHeader
        title="Comptes"
        summary={`${list.total} ${list.total > 1 ? 'comptes' : 'compte'}${isFiltered ? ' pour ces filtres' : ''}`}
        action={
          <Link href={`${PATH}/nouveau`} className={buttonClasses({ size: 'lg' })}>
            Nouveau compte
          </Link>
        }
      />
      <FilterBar path={PATH} isFiltered={isFiltered}>
        <Input
          label="Nom ou adresse e-mail"
          name="recherche"
          type="search"
          defaultValue={filters.recherche}
          maxLength={120}
        />
        <Select
          label="Rôle"
          name="role"
          placeholder="Tous les rôles"
          options={ROLES}
          defaultValue={filters.role}
        />
        <Select
          label="État"
          name="etat"
          placeholder="Tous les états"
          options={ACCOUNT_STATUSES}
          defaultValue={filters.etat}
        />
      </FilterBar>
      <DataTable
        caption="Comptes"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucun compte à afficher."
      />
      <Pagination list={list} path={PATH} filters={filters} />
    </>
  );
}
