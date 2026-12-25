import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import type { Membership, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { MEMBERSHIP_STATUSES, PAYMENT_MEANS, labelOf } from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { markReceived } from './actions';
import { FILTERS, MANAGERS, PATH, STATUS_TONES, isToReceive, readSummary, recordOf, yearParam } from './read';

export const metadata: Metadata = { title: 'Adhésions de l’année' };

const PAGE_SIZE = 20;

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

function columns(back: string): Column<Membership>[] {
  return [
    {
      header: 'Famille',
      cell: ({ id, family }) => (
        <Link href={recordOf(id)} className="font-bold wrap-anywhere">
          {family.name}
        </Link>
      ),
    },
    { header: 'Date', isCompact: true, cell: ({ joinedAt }) => formatDay(joinedAt) },
    {
      header: 'Montant',
      isCompact: true,
      cell: ({ feeCents, donationCents }) =>
        donationCents > 0 ? `${formatEuros(feeCents)} + don ${formatEuros(donationCents)}` : formatEuros(feeCents),
    },
    { header: 'Mode', cell: ({ paymentMeans }) => labelOf(PAYMENT_MEANS, paymentMeans) },
    {
      header: 'Statut',
      cell: ({ status, isDouble }) => (
        <span className="flex flex-wrap gap-2">
          <Badge tone={STATUS_TONES[status]}>{labelOf(MEMBERSHIP_STATUSES, status)}</Badge>
          {isDouble ? <Badge tone="danger">Double</Badge> : null}
        </span>
      ),
    },
    {
      header: 'Règlement',
      cell: (membership) => {
        if (membership.paymentMeans === 'CARD') return 'En ligne';
        if (membership.paymentReceivedAt) return `Reçu le ${formatDay(membership.paymentReceivedAt)}`;
        if (!isToReceive(membership)) return 'Non reçu';
        return (
          <form action={markReceived.bind(null, membership.id, back)}>
            <Button type="submit" variant="outline">
              Reçu<span className="sr-only">&nbsp;: {labelOf(PAYMENT_MEANS, membership.paymentMeans).toLowerCase()} de la famille {membership.family.name}</span>
            </Button>
          </form>
        );
      },
    },
  ];
}

export default async function MembershipsPage({ searchParams }: PageProps<'/admin/adhesions'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const year = yearParam(params);
  const tab = FILTERS.has(textParam(params, 'vue')) ? textParam(params, 'vue') : 'toutes';
  const page = pageParam(params);
  const [summary, list] = await Promise.all([
    readSummary(year),
    readAsAccount<Page<Membership>>(
      withQuery('/api/memberships', { year, filter: FILTERS.get(tab)?.filter ?? 'all', page, pageSize: PAGE_SIZE }),
    ),
  ]);
  const label = `${summary.firstYear}-${summary.firstYear + 1}`;
  const filters = { annee: String(year), vue: tab === 'toutes' ? '' : tab };
  const back = withQuery(PATH, { ...filters, page: page > 1 ? page : '' });

  return (
    <>
      <PageHeader
        title={`Adhésions ${label}`}
        summary={`${plural(summary.validated, 'validée', 'validées')} · ${summary.pending} en attente · ${summary.toReceive} à recevoir.`}
        back={{ href: withQuery(PATH, { annee: summary.firstYear - 1 }), label: `Adhésions ${summary.firstYear - 1}-${summary.firstYear}` }}
        action={
          <Link href={`${PATH}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle adhésion
          </Link>
        }
      />
      <Tabs
        label="Adhésions à afficher"
        current={tab}
        tabs={[...FILTERS].map(([value, { label: text }]) => ({
          value,
          label:
            value === 'doubles' && summary.doubles > 0
              ? `${text} (${summary.doubles})`
              : value === 'autres-etablissements' && summary.otherSchools > 0
                ? `${text} (${summary.otherSchools})`
                : text,
          href: withQuery(PATH, { annee: year, vue: value === 'toutes' ? '' : value }),
        }))}
      />
      {tab === 'autres-etablissements' ? (
        <p className="m-0">
          Ces familles ont saisi un établissement qui n’est pas dans la liste. Ouvrez leur fiche pour le choisir, ou
          ajoutez l’établissement s’il manque.
        </p>
      ) : null}
      <DataTable
        caption={`Adhésions ${label}\u00a0: ${FILTERS.get(tab)?.label.toLowerCase()}`}
        columns={columns(back)}
        rows={list.items}
        rowKey={({ id }) => id}
        empty={summary.exists ? 'Aucune adhésion dans cette vue.' : `L’année ${label} n’existe pas encore\u00a0: créez-la dans «\u00a0Années scolaires\u00a0».`}
      />
      <Pagination list={list} path={PATH} filters={filters} unit="Adhésions" />
    </>
  );
}
