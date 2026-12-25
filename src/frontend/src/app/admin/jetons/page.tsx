import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Pagination } from '@/components/admin/Pagination';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import type { ApiToken, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { SCOPES, TOKEN_STATUSES, labelOf } from '@/lib/labels';
import { pageParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';
import { NotificationAddress } from './NotificationAddress';

const PATH = '/admin/jetons';

export const metadata: Metadata = { title: 'Jetons d’API' };

const COLUMNS: Column<ApiToken>[] = [
  {
    header: 'Nom',
    cell: ({ label, prefix }) => (
      <>
        <span className="block font-bold text-strong">{label}</span>
        <code className="font-mono text-sm text-muted">{prefix}…</code>
      </>
    ),
  },
  {
    header: 'Autorisations',
    cell: ({ scopes }) => scopes.map((scope) => labelOf(SCOPES, scope)).join(', '),
  },
  { header: 'Propriétaire', cell: ({ owner }) => owner.name },
  {
    header: 'État',
    cell: ({ status }) => (
      <Badge tone={status === 'active' ? 'success' : 'neutral'}>
        {labelOf(TOKEN_STATUSES, status)}
      </Badge>
    ),
  },
  { header: 'Expiration', isCompact: true, cell: ({ expiresAt }) => formatDay(expiresAt) },
  {
    header: 'Dernier usage',
    isCompact: true,
    cell: ({ lastUsedAt }) => (lastUsedAt ? formatDay(lastUsedAt) : 'Jamais'),
  },
  {
    header: 'Action',
    cell: ({ id, label, status }) =>
      status === 'active' ? (
        <Link href={`${PATH}/${encodeURIComponent(id)}/revoquer`} className="font-bold">
          Révoquer<span className="sr-only"> le jeton {label}</span>
        </Link>
      ) : (
        'Aucune'
      ),
  },
];

export default async function TokensPage({ searchParams }: PageProps<'/admin/jetons'>) {
  await requireRole('ADMIN');
  const [list, address] = await Promise.all([
    readAsAccount<Page<ApiToken>>(withQuery('/api/api-tokens', { page: pageParam(await searchParams) })),
    readAsAccount<{ createdAt: string | null }>('/api/helloasso/secret'),
  ]);

  return (
    <>
      <PageHeader
        title="Jetons d’API"
        summary={`${list.total} ${list.total > 1 ? 'jetons' : 'jeton'}. Un jeton expiré ou révoqué disparaît au bout d’un an.`}
        action={
          <Link href={`${PATH}/nouveau`} className={buttonClasses({ size: 'lg' })}>
            Nouveau jeton
          </Link>
        }
      />
      <DataTable
        caption="Jetons d’API"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucun jeton à afficher."
      />
      <Pagination list={list} path={PATH} filters={{}} />
      <Panel title="Adresse de notification HelloAsso">
        <p className="m-0">
          HelloAsso prévient le site de chaque adhésion et de chaque paiement à cette adresse, qui contient un secret.{' '}
          {address.createdAt
            ? `L’adresse actuelle a été créée le ${formatDay(address.createdAt)}. La remplacer arrête l’ancienne aussitôt\u00a0: donnez la nouvelle à HelloAsso dans la foulée.`
            : 'Elle n’existe pas encore\u00a0: créez-la, puis donnez-la à HelloAsso.'}
        </p>
        <NotificationAddress hasAddress={address.createdAt !== null} />
      </Panel>
    </>
  );
}
