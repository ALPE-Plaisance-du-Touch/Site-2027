import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { hasRole } from '@/lib/access';
import type { HelloAssoNotification, Page } from '@/lib/api-types';
import { formatMoment } from '@/lib/dates';
import { NOTIFICATION_RESULTS, labelOf } from '@/lib/labels';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { replayNotification } from './actions';
import { MANAGERS, PATH, RESULT_TONES, VIEWS } from './read';

export const metadata: Metadata = { title: 'Notifications HelloAsso' };

const COLUMNS: Column<HelloAssoNotification>[] = [
  {
    header: 'Reçue le',
    isCompact: true,
    cell: ({ id, receivedAt }) => (
      <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold">
        {formatMoment(receivedAt)}
      </Link>
    ),
  },
  { header: 'Type', cell: ({ eventType }) => eventType ?? 'Inconnu' },
  {
    header: 'Résultat',
    cell: ({ result, message }) => (
      <span className="flex flex-col items-start gap-1">
        <Badge tone={RESULT_TONES[result]}>{labelOf(NOTIFICATION_RESULTS, result)}</Badge>
        {message ? <span className="text-sm text-muted">{message}</span> : null}
      </span>
    ),
  },
  {
    header: 'Adhésions',
    cell: ({ memberships }) =>
      memberships.length === 0
        ? 'Aucune'
        : memberships.map(({ id, family }) => (
            <Link key={id} href={`/admin/adhesions/${encodeURIComponent(id)}`} className="block wrap-anywhere">
              Famille {family.name}
            </Link>
          )),
  },
  {
    header: 'Action',
    cell: ({ id, result, receivedAt }) =>
      result === 'ERROR' ? (
        <form action={replayNotification.bind(null, id)}>
          <Button type="submit" variant="outline">
            Rejouer<span className="sr-only"> la notification reçue le {formatMoment(receivedAt)}</span>
          </Button>
        </form>
      ) : (
        'Aucune'
      ),
  },
];

export default async function NotificationsPage({ searchParams }: PageProps<'/admin/helloasso'>) {
  const account = await requireAccess(MANAGERS);
  const params = await searchParams;
  const view = VIEWS.has(textParam(params, 'vue')) ? textParam(params, 'vue') : 'toutes';
  const [list, errors] = await Promise.all([
    readAsAccount<Page<HelloAssoNotification>>(
      withQuery('/api/helloasso/notifications', { result: VIEWS.get(view)?.result ?? '', page: pageParam(params), pageSize: 20 }),
    ),
    readAsAccount<Page<HelloAssoNotification>>('/api/helloasso/notifications?result=ERROR&pageSize=1'),
  ]);

  return (
    <>
      <PageHeader
        title="Notifications HelloAsso"
        summary={`Tout ce que HelloAsso envoie au site, gardé 12 mois. ${
          errors.total === 0 ? 'Aucune notification en erreur.' : `${errors.total} en erreur, à rejouer une fois la cause réglée.`
        }`}
      />
      {hasRole(account, 'ADMIN') ? (
        <p className="m-0">
          L’adresse à donner à HelloAsso se crée dans{' '}
          <Link href="/admin/jetons" className="underline">
            Jetons d’API
          </Link>
          .
        </p>
      ) : null}
      <Tabs
        label="Notifications à afficher"
        current={view}
        tabs={[...VIEWS].map(([value, { label }]) => ({
          value,
          label,
          href: withQuery(PATH, { vue: value === 'toutes' ? '' : value }),
        }))}
      />
      <DataTable
        caption={`Notifications HelloAsso : ${VIEWS.get(view)?.label.toLowerCase()}`}
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucune notification dans cette vue."
      />
      <Pagination list={list} path={PATH} filters={{ vue: view === 'toutes' ? '' : view }} unit="Notifications" />
    </>
  );
}
