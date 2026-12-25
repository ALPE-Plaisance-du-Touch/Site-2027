import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { Tabs } from '@/components/admin/Tabs';
import { buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import type { AgendaEvent, Page } from '@/lib/api-types';
import { formatEventDates } from '@/lib/dates';
import { EVENT_TYPES, labelOf } from '@/lib/labels';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';
import { categoryChoices } from '../actualites/read';
import { VisibilityBadge } from './VisibilityBadge';
import { PLACES, SCREEN } from './read';

export const metadata: Metadata = { title: 'Agenda' };

const VISIBILITY_FILTER = new Map([
  ['PUBLIC', 'Publics'],
  ['INTERNAL', 'Internes'],
]);

const COLUMNS: Column<AgendaEvent>[] = [
  {
    header: 'Titre',
    cell: ({ id, title }) => (
      <Link href={`${SCREEN}/${encodeURIComponent(id)}`} className="font-bold">
        {title}
      </Link>
    ),
  },
  { header: 'Date', cell: (event) => formatEventDates(event) },
  { header: 'Type', cell: ({ type }) => labelOf(EVENT_TYPES, type) },
  { header: 'Lieu', cell: ({ place }) => place?.name ?? '—' },
  { header: 'Visibilité', cell: ({ visibility }) => <VisibilityBadge visibility={visibility} /> },
  { header: 'État', cell: ({ status }) => <PublicationBadge status={status} /> },
];

export default async function AgendaPage({ searchParams }: PageProps<'/admin/agenda'>) {
  await requireRole('EDITOR');
  const params = await searchParams;
  const categories = await categoryChoices();
  const isPast = textParam(params, 'quand') === 'passes';
  const filters = {
    quand: isPast ? 'passes' : '',
    visibilite: choiceParam(params, 'visibilite', VISIBILITY_FILTER),
    categorie: choiceParam(params, 'categorie', new Map(categories)),
  };
  const list = await readAsAccount<Page<AgendaEvent>>(
    withQuery('/api/events', {
      when: isPast ? 'past' : 'upcoming',
      visibility: filters.visibilite,
      action: filters.categorie,
      page: pageParam(params),
    }),
  );
  const isFiltered = Boolean(filters.visibilite || filters.categorie);

  return (
    <>
      <PageHeader
        title="Agenda"
        summary={`${list.total} ${list.total > 1 ? 'événements' : 'événement'} ${isPast ? 'passés' : 'à venir'}${isFiltered ? ' pour ces filtres' : ''}. Un événement quitte «\u00a0À venir\u00a0» de lui-même, une fois terminé.`}
        action={
          <div className="flex flex-wrap gap-3">
            <Link href={PLACES} className={buttonClasses({ variant: 'outline', size: 'lg' })}>
              Lieux
            </Link>
            <Link href={`${SCREEN}/nouveau`} className={buttonClasses({ size: 'lg' })}>
              Nouvel événement
            </Link>
          </div>
        }
      />
      <Tabs
        label="Période"
        current={filters.quand}
        tabs={[
          { value: '', label: 'À venir', href: withQuery(SCREEN, { ...filters, quand: '' }) },
          { value: 'passes', label: 'Passés', href: withQuery(SCREEN, { ...filters, quand: 'passes' }) },
        ]}
      />
      <FilterBar path={SCREEN} isFiltered={isFiltered}>
        {isPast ? <input type="hidden" name="quand" value="passes" /> : null}
        <Select label="Visibilité" name="visibilite" placeholder="Toutes" options={VISIBILITY_FILTER} defaultValue={filters.visibilite} />
        <Select label="Catégorie" name="categorie" placeholder="Toutes les catégories" options={categories} defaultValue={filters.categorie} />
      </FilterBar>
      <DataTable
        caption={isPast ? 'Événements passés' : 'Événements à venir'}
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty={isPast ? 'Aucun événement passé à afficher.' : 'Aucun événement à venir.'}
      />
      <Pagination list={list} path={SCREEN} filters={filters} unit="Événements" />
    </>
  );
}
