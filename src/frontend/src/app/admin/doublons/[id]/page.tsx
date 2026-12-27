import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import type { DuplicateGroupDetail, DuplicateRecord } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { DUPLICATE_STATES, labelOf } from '@/lib/labels';
import { readAsAccount, requireAccess } from '@/lib/session';
import { displayPhone } from '../../familles/read';
import { dismissGroup } from '../actions';
import { MANAGERS, PATH, describeGroup } from '../read';

export const metadata: Metadata = { title: 'Doublon' };

const nameOf = ({ firstName, lastName }: DuplicateRecord) => `${firstName || '(sans prénom)'} ${lastName}`;

function RecordCard({ record, isProposed, isOpen }: { record: DuplicateRecord; isProposed: boolean; isOpen: boolean }) {
  const rows: [string, string][] = [
    ['Adresse e-mail', record.email ?? 'Aucune'],
    ['Téléphone', record.phone ? displayPhone(record.phone) : 'Aucun'],
    ['Métier', record.occupation ?? 'Non précisé'],
    ['Famille', record.family ? `${record.family.name}, ${record.family.memberships} adhésion(s)` : 'Aucune'],
    ['Mandats', String(record.mandates)],
    ['Compte', record.isLinkedToAccount ? 'Lié à un compte' : 'Aucun'],
    ['Créée le', formatDay(record.createdAt)],
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-line-subtle p-4">
      <span className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg wrap-anywhere">{nameOf(record)}</h3>
        {isProposed ? <Badge tone="info">Proposée à garder</Badge> : null}
      </span>
      <dl className="m-0 grid gap-2">
        {rows.map(([term, value]) => (
          <div key={term} className="flex flex-col">
            <dt className="text-sm font-bold text-strong">{term}</dt>
            <dd className="m-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {record.family ? (
        <Link href={`/admin/familles/${encodeURIComponent(record.family.id)}`} className="self-start py-2 font-bold">
          Famille {record.family.name}&nbsp;→
        </Link>
      ) : null}
      {isOpen ? (
        <span className="flex items-center gap-3">
          <input
            type="radio"
            id={`garder-${record.id}`}
            name="garder"
            value={record.id}
            defaultChecked={isProposed}
            form="keep"
            className="h-5 w-5 shrink-0 cursor-pointer accent-primary"
          />
          <label htmlFor={`garder-${record.id}`} className="cursor-pointer font-semibold text-strong">
            Garder {nameOf(record)}
          </label>
        </span>
      ) : null}
    </div>
  );
}

export default async function DuplicatePage({ params }: PageProps<'/admin/doublons/[id]'>) {
  await requireAccess(MANAGERS);
  const { id } = await params;
  const group = await readAsAccount<DuplicateGroupDetail>(`/api/duplicates/${id}`);
  const isOpen = group.state === 'PENDING' || group.state === 'FAILED';
  const records = [...group.records].sort((a, b) => Number(b.id === group.proposedKeepId) - Number(a.id === group.proposedKeepId));

  return (
    <>
      <PageHeader
        title="Doublon"
        back={{ href: PATH, label: 'Doublons' }}
        summary={`${describeGroup(group)}. Trouvé le ${formatDay(group.detectedAt)}.`}
      />
      <p className="m-0">
        <Badge tone={group.state === 'FAILED' ? 'danger' : group.state === 'MERGED' ? 'success' : 'neutral'}>
          {labelOf(DUPLICATE_STATES, group.state)}
        </Badge>
      </p>
      {group.result ? (
        <Callout tone={group.state === 'FAILED' ? 'warning' : 'info'} title={group.state === 'FAILED' ? 'Fusion impossible' : 'Résultat'}>
          {group.result}
        </Callout>
      ) : null}
      {isOpen && group.hasSeveralFirstNames ? (
        <Callout tone="warning" title="Plusieurs prénoms dans ce groupe">
          Une fiche sans prénom relie peut-être deux personnes. Vérifiez avant de fusionner.
        </Callout>
      ) : null}
      <Panel title={isOpen ? 'Fiches à comparer' : 'Fiches restantes'}>
        {records.length > 0 ? (
          <div className={`grid gap-4 @fields-2:grid-cols-2 ${records.length > 2 ? '@fields-3:grid-cols-3' : ''}`}>
            {records.map((record) => (
              <RecordCard key={record.id} record={record} isProposed={record.id === group.proposedKeepId} isOpen={isOpen} />
            ))}
          </div>
        ) : (
          <p className="m-0">Aucune fiche de ce groupe n’existe encore.</p>
        )}
        {isOpen ? (
          <>
            <p className="m-0">
              Fusionner garde la fiche choisie, la complète avec les autres, et y rattache mandats, compte, famille, enfants et
              adhésions. L’étape suivante montre la fiche finale, que vous pouvez corriger avant de confirmer.
            </p>
            <div className="flex flex-wrap gap-3">
              <form id="keep" method="get" action={`${PATH}/${encodeURIComponent(group.id)}/fusion`}>
                <Button type="submit" size="lg">
                  Voir la fiche finale
                </Button>
              </form>
              <form action={dismissGroup.bind(null, group.id)}>
                <Button type="submit" variant="outline" size="lg">
                  Ne pas fusionner
                </Button>
              </form>
            </div>
          </>
        ) : null}
      </Panel>
    </>
  );
}
