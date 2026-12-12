import type { Metadata } from 'next';
import { FilterBar } from '@/components/admin/FilterBar';
import { Pagination } from '@/components/admin/Pagination';
import { PageHero } from '@/components/site/PageHero';
import { NewsCards } from '@/components/site/summaries';
import { Select } from '@/components/ui/Select';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { ActionSummary, NewsSummary, PublicList, PublicPagedList, SchoolSummary } from '@/lib/public-types';
import { choiceParam, pageParam, withQuery } from '@/lib/query';

const PATH = '/actualites';
const PAGE_SIZE = 9;
const LEAD = 'Ce qui se passe dans les écoles, au collège, au lycée et dans nos commissions.';

export const metadata: Metadata = publicMetadata({ title: 'Actualités', description: LEAD, path: PATH });

export default async function NewsPage({ searchParams }: PageProps<'/actualites'>) {
  const params = await searchParams;
  const [actions, schools] = await Promise.all([
    readPublic<PublicList<ActionSummary>>('/api/public/actions'),
    readPublic<PublicList<SchoolSummary>>('/api/public/schools'),
  ]);
  const actionChoices = new Map(actions.items.map(({ slug, name }) => [slug, name]));
  const schoolChoices = new Map(schools.items.map(({ slug, shortName }) => [slug, shortName]));
  // Only known values reach the API: anything else is as if the filter were not set.
  const filters = {
    action: choiceParam(params, 'action', actionChoices),
    etablissement: choiceParam(params, 'etablissement', schoolChoices),
  };
  const page = pageParam(params);
  const news = await readPublic<PublicPagedList<NewsSummary>>(
    withQuery('/api/public/news', { action: filters.action, school: filters.etablissement, page, pageSize: PAGE_SIZE }),
  );
  const isFiltered = Boolean(filters.action || filters.etablissement);

  return (
    <>
      <PageHero title="Actualités" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12">
        <FilterBar path={PATH} isFiltered={isFiltered}>
          <Select label="Action" name="action" placeholder="Toutes" options={actionChoices} defaultValue={filters.action} />
          <Select
            label="Établissement"
            name="etablissement"
            placeholder="Tous"
            options={schoolChoices}
            defaultValue={filters.etablissement}
          />
        </FilterBar>
        {news.items.length > 0 ? (
          <NewsCards items={news.items} files={news.files} headingLevel={2} eagerFirst />
        ) : (
          <p className="m-0 text-md">{isFiltered ? 'Aucune actualité pour ces filtres.' : 'Aucune actualité pour le moment.'}</p>
        )}
        <Pagination list={news} path={PATH} filters={filters} unit="Actualités" />
      </div>
    </>
  );
}
