import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { DuplicateGroup, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { DUPLICATE_STATES, labelOf } from '@/lib/labels';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { detectDuplicates } from './actions';
import { MANAGERS, PATH, describeGroup } from './read';

export const metadata: Metadata = { title: 'Doublons' };

const VIEWS = new Map([
  ['a-valider', { view: 'to-decide', label: 'À valider' }],
  ['fusionnes', { view: 'merged', label: 'Fusionnés' }],
  ['ecartes', { view: 'dismissed', label: 'Écartés' }],
]);

export default async function DuplicatesPage({ searchParams }: PageProps<'/admin/doublons'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const tab = VIEWS.has(textParam(params, 'vue')) ? textParam(params, 'vue') : 'a-valider';
  const list = await readAsAccount<Page<DuplicateGroup>>(
    withQuery('/api/duplicates', { view: VIEWS.get(tab)?.view ?? 'to-decide', page: pageParam(params), pageSize: 20 }),
  );

  return (
    <>
      <PageHeader
        title="Doublons"
        summary="Des fiches qui désignent probablement la même personne. Le site cherche chaque jour, et fusionne seul les cas sûrs&nbsp;: même adresse ou même téléphone, un seul prénom. Les autres attendent votre décision."
        action={
          <form action={detectDuplicates}>
            <Button type="submit" variant="outline" size="lg">
              Chercher maintenant
            </Button>
          </form>
        }
      />
      <Tabs
        label="Doublons à afficher"
        current={tab}
        tabs={[...VIEWS].map(([value, { label }]) => ({ value, label, href: withQuery(PATH, { vue: value === 'a-valider' ? '' : value }) }))}
      />
      {list.items.length === 0 ? (
        <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">
          {tab === 'a-valider' ? 'Aucun doublon à valider.' : 'Aucun doublon dans cette vue.'}
        </p>
      ) : (
        <ul
          aria-label={`Doublons\u00a0: ${VIEWS.get(tab)?.label.toLowerCase()}`}
          className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line-subtle bg-card p-0 shadow-sm"
        >
          {list.items.map((group) => (
            <li key={group.id} className="flex flex-col gap-1 border-t border-line-subtle px-5 py-4 first:border-t-0">
              <Link href={`${PATH}/${encodeURIComponent(group.id)}`} className="font-bold">
                {describeGroup(group)}
              </Link>
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <Badge tone={group.state === 'FAILED' ? 'danger' : group.state === 'MERGED' ? 'success' : 'neutral'}>
                  {labelOf(DUPLICATE_STATES, group.state)}
                </Badge>
                Trouvé le {formatDay(group.detectedAt)}
                {group.decidedAt ? `, décidé le ${formatDay(group.decidedAt)}${group.decidedBy ? ` par ${group.decidedBy.name}` : ' par le site'}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pagination list={list} path={PATH} filters={{ vue: tab === 'a-valider' ? '' : tab }} unit="Doublons" />
    </>
  );
}
