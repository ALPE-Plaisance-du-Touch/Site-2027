import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { Tabs } from '@/components/admin/Tabs';
import { buttonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { News, NewsCounts, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';
import { SCREEN, categoryChoices } from './read';

export const metadata: Metadata = { title: 'Actualités' };

const MAX_SEARCH_LENGTH = 100;

/** The tabs, as they appear in the address, and the status each asks the API. */
const TABS = new Map<string, { label: string; status: string; count: keyof NewsCounts }>([
  ['', { label: 'Toutes', status: '', count: 'ALL' }],
  ['publiees', { label: 'Publiées', status: 'PUBLISHED', count: 'PUBLISHED' }],
  ['programmees', { label: 'Programmées', status: 'SCHEDULED', count: 'SCHEDULED' }],
  ['brouillons', { label: 'Brouillons', status: 'DRAFT', count: 'DRAFT' }],
]);

const COLUMNS: Column<News>[] = [
  {
    header: 'Titre',
    cell: ({ id, title }) => (
      <Link href={`${SCREEN}/${encodeURIComponent(id)}`} className="font-bold">
        {title}
      </Link>
    ),
  },
  { header: 'Catégories', cell: ({ actions }) => actions.map(({ name }) => name).join(', ') || '—' },
  { header: 'État', cell: ({ status }) => <PublicationBadge status={status} /> },
  { header: 'Publication', isCompact: true, cell: ({ publishedAt }) => (publishedAt ? formatDay(publishedAt) : '—') },
  {
    header: 'Modifiée',
    cell: ({ updatedAt, updatedBy }) => (
      <>
        <span className="block whitespace-nowrap">{formatDay(updatedAt)}</span>
        {updatedBy ? <span className="block text-sm text-muted">par {updatedBy.name}</span> : null}
      </>
    ),
  },
];

export default async function NewsPage({ searchParams }: PageProps<'/admin/actualites'>) {
  await requireRole('EDITOR');
  const params = await searchParams;
  const categories = await categoryChoices();
  const tab = TABS.has(textParam(params, 'etat')) ? textParam(params, 'etat') : '';
  const filters = {
    etat: tab,
    categorie: choiceParam(params, 'categorie', new Map(categories)),
    recherche: textParam(params, 'recherche').slice(0, MAX_SEARCH_LENGTH),
  };
  const list = await readAsAccount<Page<News> & { counts: NewsCounts }>(
    withQuery('/api/news', {
      status: TABS.get(tab)?.status ?? '',
      action: filters.categorie,
      search: filters.recherche,
      page: pageParam(params),
    }),
  );
  const { counts } = list;
  const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

  return (
    <>
      <PageHeader
        title="Actualités"
        summary={`${plural(counts.ALL, 'actualité', 'actualités')}${filters.categorie || filters.recherche ? ' pour ces filtres' : ''}, dont ${plural(counts.DRAFT, 'brouillon', 'brouillons')}`}
        action={
          <Link href={`${SCREEN}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle actualité
          </Link>
        }
      />
      <Tabs
        label="États"
        current={tab}
        tabs={[...TABS].map(([value, { label, count }]) => ({
          value,
          label: `${label} (${counts[count]})`,
          href: withQuery(SCREEN, { ...filters, etat: value }),
        }))}
      />
      <FilterBar path={SCREEN} isFiltered={Boolean(filters.categorie || filters.recherche)}>
        {tab ? <input type="hidden" name="etat" value={tab} /> : null}
        <Select label="Catégorie" name="categorie" placeholder="Toutes les catégories" options={categories} defaultValue={filters.categorie} />
        <Input label="Titre" name="recherche" type="search" defaultValue={filters.recherche} maxLength={MAX_SEARCH_LENGTH} />
      </FilterBar>
      <DataTable caption="Actualités" columns={COLUMNS} rows={list.items} rowKey={({ id }) => id} empty="Aucune actualité à afficher." />
      <Pagination list={list} path={SCREEN} filters={filters} unit="Actualités" />
    </>
  );
}
