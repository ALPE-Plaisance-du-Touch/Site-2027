import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpNote } from '@/components/admin/HelpNote';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { Page, ProposedChange } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { CHANGE_STATES, FIELDS, GUARDIAN_RANKS, labelOf } from '@/lib/labels';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { displayPhone } from '../familles/read';
import { decideChange } from './actions';

export const metadata: Metadata = { title: 'Modifications proposées' };

const PATH = '/admin/modifications';
const MANAGERS = ['BUREAU', 'TREASURY'] as const;

const VIEWS = new Map([
  ['a-traiter', { state: 'PENDING', label: 'À traiter' }],
  ['acceptees', { state: 'ACCEPTED', label: 'Acceptées' }],
  ['refusees', { state: 'REFUSED', label: 'Refusées' }],
]);

const shown = (field: ProposedChange['field'], value: string | null) =>
  value ? (field === 'phone' ? displayPhone(value) : value) : 'vide';

function ChangeItem({ change }: { change: ProposedChange }) {
  const { id, field, guardian, membership, state } = change;
  const who = `${guardian.rank ? `${labelOf(GUARDIAN_RANKS, guardian.rank)}\u00a0: ` : ''}${guardian.firstName} ${guardian.lastName}`;
  const what = labelOf(FIELDS, field).toLowerCase();
  return (
    <li className="flex flex-col gap-3 border-t border-line-subtle px-5 py-4 first:border-t-0">
      <div className="flex flex-col gap-1">
        <span className="font-bold wrap-anywhere">
          {guardian.family ? (
            <Link href={`/admin/familles/${encodeURIComponent(guardian.family.id)}`} className="underline">
              Famille {guardian.family.name}
            </Link>
          ) : (
            'Sans famille'
          )}{' '}
          · {who}
        </span>
        <span className="wrap-anywhere">
          {labelOf(FIELDS, field)}&nbsp;: {shown(field, change.currentValue)}&nbsp;→ <strong>{shown(field, change.proposedValue)}</strong>
        </span>
        <span className="text-sm text-muted">
          Proposée le {formatDay(change.createdAt)}
          {membership ? ` par l’adhésion ${membership.firstYear}-${membership.firstYear + 1}` : ''}
          {change.decidedAt ? ` · décidée le ${formatDay(change.decidedAt)}${change.decidedBy ? ` par ${change.decidedBy.name}` : ''}` : ''}
        </span>
      </div>
      {state === 'PENDING' ? (
        <div className="flex flex-wrap gap-3">
          <form action={decideChange.bind(null, id, true)}>
            <Button type="submit">
              Accepter<span className="sr-only">&nbsp;: {what} de {guardian.firstName} {guardian.lastName}</span>
            </Button>
          </form>
          <form action={decideChange.bind(null, id, false)}>
            <Button type="submit" variant="outline">
              Refuser<span className="sr-only">&nbsp;: {what} de {guardian.firstName} {guardian.lastName}</span>
            </Button>
          </form>
        </div>
      ) : (
        <span>
          <Badge tone={state === 'ACCEPTED' ? 'success' : 'neutral'}>{labelOf(CHANGE_STATES, state)}</Badge>
        </span>
      )}
    </li>
  );
}

/** The differences a membership brought when its payer was not recognised by their address. */
export default async function ProposedChangesPage({ searchParams }: PageProps<'/admin/modifications'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const view = VIEWS.has(textParam(params, 'vue')) ? textParam(params, 'vue') : 'a-traiter';
  const state = VIEWS.get(view)?.state ?? 'PENDING';
  const list = await readAsAccount<Page<ProposedChange>>(
    withQuery('/api/proposed-changes', { state, page: pageParam(params), pageSize: 20 }),
  );
  const filters = { vue: view === 'a-traiter' ? '' : view };

  return (
    <>
      <PageHeader
        title="Modifications proposées"
        summary="Des différences entre une adhésion HelloAsso et la fiche de la famille, à accepter ou à refuser."
      />
      <HelpNote name="modifications" title="Pourquoi une validation&nbsp;?">
        <p className="m-0">
          À chaque adhésion HelloAsso, le site compare les informations saisies avec la fiche de la famille. Le plus souvent, il la met
          à jour tout seul. Il vous demande votre avis dans deux cas&nbsp;:
        </p>
        <ul className="m-0 flex list-disc flex-col gap-2 pl-5">
          <li>
            <strong>L’adresse e-mail du payeur n’est pas celle d’un parent de la fiche.</strong> Le site a retrouvé la famille par un nom ou
            un téléphone&nbsp;: c’est peut-être un parent qui a changé d’adresse, un grand-parent qui a payé, ou un homonyme.
          </li>
          <li>
            <strong>Le nom ou le prénom d’une personne liée à un compte change.</strong> Son compte peut ouvrir des droits&nbsp;: son
            identité se vérifie toujours.
          </li>
        </ul>
        <p className="m-0">
          Accepter remplace la valeur actuelle, refuser la garde. En cas de doute, demandez à la famille avant de décider.
        </p>
      </HelpNote>
      <Tabs
        label="Modifications à afficher"
        current={view}
        tabs={[...VIEWS].map(([value, { label }]) => ({
          value,
          label,
          href: withQuery(PATH, { vue: value === 'a-traiter' ? '' : value }),
        }))}
      />
      {list.items.length === 0 ? (
        <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">
          {state === 'PENDING' ? 'Aucune modification à traiter.' : 'Aucune modification dans cette vue.'}
        </p>
      ) : (
        <ul
          aria-label={`Modifications ${VIEWS.get(view)?.label.toLowerCase()}`}
          className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line-subtle bg-card p-0 shadow-sm"
        >
          {list.items.map((change) => (
            <ChangeItem key={change.id} change={change} />
          ))}
        </ul>
      )}
      <Pagination list={list} path={PATH} filters={filters} unit="Modifications" />
    </>
  );
}
