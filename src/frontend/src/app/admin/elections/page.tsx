import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Fields } from '@/components/admin/Fields';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { canOpen } from '@/lib/access';
import type { ElectoralList } from '@/lib/api-types';
import { currentSchoolYear } from '@/lib/dates';
import { REPRESENTATIVES_SHOWN, labelOf } from '@/lib/labels';
import { textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { schoolChoices } from '../familles/read';
import { createList } from './actions';
import { MANAGERS, PATH, recordOf } from './read';

export const metadata: Metadata = { title: 'Élections' };

export default async function ElectionsPage({ searchParams }: PageProps<'/admin/elections'>) {
  const account = await requireAccess(MANAGERS);
  const params = await searchParams;
  const typed = Number(textParam(params, 'annee'));
  const current = Number(currentSchoolYear().slice(0, 4));
  const year = Number.isInteger(typed) && typed >= 2000 && typed <= 2100 ? typed : current;
  const isBureau = canOpen(account, 'BUREAU');
  const [{ items }, schools] = await Promise.all([
    readAsAccount<{ items: ElectoralList[] }>(withQuery('/api/elections', { year })),
    isBureau ? schoolChoices() : Promise.resolve([] as [string, string][]),
  ]);
  const withoutList = schools.filter(([id]) => !items.some(({ school }) => school.id === id));

  return (
    <>
      <PageHeader
        title={`Élections ${year}-${year + 1}`}
        summary={
          isBureau
            ? 'Une liste ALPE par établissement\u00a0: ses résultats, ses candidats, ce que montre sa page publique et où vont ses messages.'
            : 'La liste que vous conduisez\u00a0: ses résultats, ses candidats et ce que montre la page de l’établissement.'
        }
        back={{ href: withQuery(PATH, { annee: year - 1 }), label: `Élections ${year - 1}-${year}` }}
      />
      {items.length === 0 ? (
        <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">Aucune liste pour cette année.</p>
      ) : (
        <ul aria-label={`Listes ${year}-${year + 1}`} className="m-0 grid list-none gap-4 p-0 lg:grid-cols-2">
          {items.map((list) => (
            <li key={list.id} className="flex flex-col gap-2 rounded-lg border border-line-subtle bg-card p-5 shadow-sm">
              <Link href={recordOf(list.id)} className="text-lg font-bold">
                {list.school.shortName}
              </Link>
              <span className="text-sm text-muted">
                {list.candidateCount} {list.candidateCount > 1 ? 'candidats' : 'candidat'}
                {list.turnout !== null ? ` · participation ${String(list.turnout).replace('.', ',')}\u00a0%` : ''}
                {` · site\u00a0: ${labelOf(REPRESENTATIVES_SHOWN, list.shown).toLowerCase()}`}
              </span>
              {list.toRemind > 0 ? (
                <span>
                  <Badge tone="warning">{`${list.toRemind} à relancer`}</Badge>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {isBureau && withoutList.length > 0 ? (
        <Panel title="Nouvelle liste">
          <form action={createList} className="flex flex-col gap-5">
            <input type="hidden" name="firstYear" value={year} />
            <Fields>
              <Select label="Établissement" name="schoolId" placeholder="Choisissez" options={withoutList} />
            </Fields>
            <Button type="submit" size="lg" className="self-start">
              Créer la liste
            </Button>
          </form>
        </Panel>
      ) : null}
    </>
  );
}
