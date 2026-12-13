import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import type { CandidateToRemind, Reminders } from '@/lib/api-types';
import { pageParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { MANAGERS, readSummary, yearParam } from '../adhesions/read';
import { displayPhone } from '../familles/read';

export const metadata: Metadata = { title: 'Relances' };

const PATH = '/admin/relances';

type Row = Reminders['items'][number];

const COLUMNS: Column<Row>[] = [
  {
    header: 'Famille',
    cell: ({ id, name }) => (
      <Link href={`/admin/familles/${encodeURIComponent(id)}`} className="font-bold wrap-anywhere">
        {name}
      </Link>
    ),
  },
  {
    header: 'Parents',
    cell: ({ guardians }) =>
      guardians.length === 0 ? (
        'Aucun'
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {guardians.map(({ id, firstName, lastName, email, phone }) => (
            <li key={id} className="flex flex-col">
              <span>
                {firstName} {lastName}
              </span>
              {email ? <a href={`mailto:${email}`} className="wrap-anywhere">{email}</a> : null}
              {phone ? <span className="text-sm text-muted">{displayPhone(phone)}</span> : null}
            </li>
          ))}
        </ul>
      ),
  },
];

const CANDIDATE_COLUMNS: Column<CandidateToRemind>[] = [
  { header: 'Candidat', cell: ({ firstName, lastName }) => <span className="font-bold">{`${firstName} ${lastName}`}</span> },
  {
    header: 'Liste',
    cell: ({ list }) => (
      <Link href={`/admin/elections/${encodeURIComponent(list.id)}`} className="wrap-anywhere">
        {list.school.shortName}
      </Link>
    ),
  },
  {
    header: 'Famille',
    cell: ({ guardian }) =>
      guardian?.family ? (
        <Link href={`/admin/familles/${encodeURIComponent(guardian.family.id)}`} className="wrap-anywhere">
          {guardian.family.name}
        </Link>
      ) : (
        'Aucune'
      ),
  },
];

/** The families of last year that have not joined this one: to renew until 30 September. */
export default async function RemindersPage({ searchParams }: PageProps<'/admin/relances'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const year = yearParam(params);
  const [summary, list, candidates] = await Promise.all([
    readSummary(year),
    readAsAccount<Reminders>(withQuery('/api/memberships/reminders', { year, page: pageParam(params), pageSize: 20 })),
    readAsAccount<{ items: CandidateToRemind[] }>('/api/elections/reminders'),
  ]);
  const label = `${summary.firstYear}-${summary.firstYear + 1}`;
  const previous = `${summary.firstYear - 1}-${summary.firstYear}`;
  const isRenewal = list.period === 'TO_RENEW';
  const count = `${list.total} ${list.total > 1 ? 'familles' : 'famille'}`;

  return (
    <>
      <PageHeader
        title="Relances"
        summary={`Les familles adhérentes en ${previous} qui n’ont pas encore adhéré pour ${label}, et les candidats des listes ALPE dont la famille n’a pas cotisé.`}
      />
      <section aria-labelledby="to-renew" className="flex flex-col gap-4">
        <h2 id="to-renew" className="text-xl">
          {isRenewal ? 'À renouveler' : 'Non réadhérentes'}
        </h2>
        <p className="m-0">
          {isRenewal
            ? `${count} à renouveler. Elles gardent leurs accès d’adhérentes jusqu’au 30 septembre.`
            : `${count} n’${list.total > 1 ? 'ont' : 'a'} pas réadhéré. Elles ne sont plus adhérentes depuis le 1er octobre.`}
        </p>
        <DataTable
          caption={isRenewal ? 'Familles à renouveler' : 'Familles non réadhérentes'}
          columns={COLUMNS}
          rows={list.items}
          rowKey={({ id }) => id}
          empty={`Toutes les familles de ${previous} ont adhéré pour ${label}.`}
        />
        <Pagination list={list} path={PATH} filters={{ annee: String(year) }} unit="Familles" />
      </section>
      <section aria-labelledby="candidates" className="flex flex-col gap-4">
        <h2 id="candidates" className="text-xl">
          Candidats sans cotisation
        </h2>
        <DataTable
          caption="Candidats dont la famille n’a pas cotisé cette année"
          columns={CANDIDATE_COLUMNS}
          rows={candidates.items}
          rowKey={({ id }) => id}
          empty="Tous les candidats des listes de l’année sont à jour, ou ne sont pas liés à une fiche."
        />
      </section>
    </>
  );
}
