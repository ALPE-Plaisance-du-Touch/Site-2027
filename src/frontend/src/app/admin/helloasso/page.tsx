import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { hasRole } from '@/lib/access';
import type { HelloAssoNotification, Page, Reconciliations } from '@/lib/api-types';
import { formatMoment } from '@/lib/dates';
import { NOTIFICATION_RESULTS, NOTIFICATION_TYPES, RUN_STATUSES, labelOf } from '@/lib/labels';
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
  { header: 'Type', cell: ({ eventType }) => (eventType ? labelOf(NOTIFICATION_TYPES, eventType) : 'Inconnu') },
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

const RUN_TONES = { RUNNING: 'info', SUCCEEDED: 'success', FAILED: 'danger', SKIPPED: 'neutral' } as const;

/** The weekly comparison with the HelloAsso API: whether it is set, and its last runs. */
function ReconciliationPanel({ reconciliations: { isConfigured, runs } }: { reconciliations: Reconciliations }) {
  return (
    <Panel title="Derniers rapprochements">
      <p className="m-0">
        {isConfigured
          ? 'Chaque lundi, le site compare les commandes de la campagne, lues chez HelloAsso, à ce qu’il a enregistré, et rattrape les écarts.'
          : 'Le rapprochement n’est pas réglé\u00a0: les identifiants de l’API HelloAsso ne sont pas donnés au site. Les notifications restent la seule source des adhésions en ligne.'}
      </p>
      {runs.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {runs.map(({ id, startedAt, status, message, differences }) => (
            <li key={id} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{formatMoment(startedAt)}</span>
                <Badge tone={RUN_TONES[status]}>{labelOf(RUN_STATUSES, status)}</Badge>
              </span>
              {message ? <span>{message}</span> : null}
              {differences.length > 0 ? (
                <ul className="m-0 flex flex-col gap-1 pl-5">
                  {differences.map(({ kind, ref, membershipId }) => (
                    <li key={`${kind}-${ref}`}>
                      {kind === 'MISSING' ? 'Commande absente, enregistrée' : 'Statut corrigé'}&nbsp;:{' '}
                      {membershipId ? (
                        <Link href={`/admin/adhesions/${encodeURIComponent(membershipId)}`} className="underline">
                          article {ref}
                        </Link>
                      ) : (
                        `article ${ref}`
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0">Aucun rapprochement pour l’instant.</p>
      )}
    </Panel>
  );
}

export default async function NotificationsPage({ searchParams }: PageProps<'/admin/helloasso'>) {
  const account = await requireAccess(MANAGERS);
  const params = await searchParams;
  const view = VIEWS.has(textParam(params, 'vue')) ? textParam(params, 'vue') : 'toutes';
  const [list, errors, reconciliations] = await Promise.all([
    readAsAccount<Page<HelloAssoNotification>>(
      withQuery('/api/helloasso/notifications', { result: VIEWS.get(view)?.result ?? '', page: pageParam(params), pageSize: 20 }),
    ),
    readAsAccount<Page<HelloAssoNotification>>('/api/helloasso/notifications?result=ERROR&pageSize=1'),
    readAsAccount<Reconciliations>('/api/helloasso/reconciliations'),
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
        caption={`Notifications HelloAsso\u00a0: ${VIEWS.get(view)?.label.toLowerCase()}`}
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucune notification dans cette vue."
      />
      <Pagination list={list} path={PATH} filters={{ vue: view === 'toutes' ? '' : view }} unit="Notifications" />
      <ReconciliationPanel reconciliations={reconciliations} />
    </>
  );
}
