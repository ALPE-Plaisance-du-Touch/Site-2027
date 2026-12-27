import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Panel } from '@/components/admin/Panel';
import { Input } from '@/components/ui/Input';
import type { Media, Page } from '@/lib/api-types';
import { pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';
import { MediaCard } from './MediaCard';
import { MediaDetail } from './MediaDetail';
import { UploadForm } from './UploadForm';
import { PATH, TABS, readMedia } from './read';

export const metadata: Metadata = { title: 'Médiathèque' };

// Full rows by 6, 4, 3 and 2.
const PAGE_SIZE = 24;
const MAX_SEARCH_LENGTH = 200;

type Library = Page<Media> & { imagesWithoutAltText: number };

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

export default async function MediaLibraryPage({ searchParams }: PageProps<'/admin/mediatheque'>) {
  await requireRole('EDITOR');
  const params = await searchParams;
  const tab = TABS.has(textParam(params, 'type')) ? textParam(params, 'type') : '';
  const filters = {
    type: tab,
    recherche: textParam(params, 'recherche').slice(0, MAX_SEARCH_LENGTH),
  };
  const page = pageParam(params);
  const isFiltered = Object.values(filters).some(Boolean);
  const selectedId = textParam(params, 'fichier');

  const [library, selected] = await Promise.all([
    readAsAccount<Library>(
      withQuery('/api/media', {
        ...TABS.get(tab)?.query,
        search: filters.recherche,
        page,
        pageSize: PAGE_SIZE,
      }),
    ),
    selectedId ? readMedia(encodeURIComponent(selectedId)) : null,
  ]);
  // The list as it is now, to come back to after a change.
  const listQuery = new URLSearchParams(
    Object.entries({ ...filters, page: page > 1 ? String(page) : '' }).filter(([, value]) => value),
  ).toString();
  const hrefOf = (id: string) => withQuery(PATH, { ...filters, page: page > 1 ? page : '', fichier: id });

  const missing = library.imagesWithoutAltText;
  return (
    <>
      <PageHeader
        title="Médiathèque"
        summary={
          `${plural(library.total, 'fichier', 'fichiers')}${isFiltered ? ' pour ces filtres' : ''}` +
          (missing > 0
            ? `, ${isFiltered ? 'et dans toute la médiathèque ' : 'dont '}${plural(missing, 'image', 'images')} sans texte alternatif`
            : '')
        }
      />

      <Panel title="Ajouter des fichiers">
        <UploadForm list={listQuery} />
      </Panel>

      <nav aria-label="Types de fichiers">
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {[...TABS].map(([value, { label }]) => (
            <li key={value}>
              <Link
                href={withQuery(PATH, { type: value, recherche: filters.recherche })}
                aria-current={value === tab ? 'page' : undefined}
                className={`inline-flex min-h-control-md items-center rounded-pill border-2 px-4 text-sm font-bold ${
                  value === tab ? 'border-primary bg-primary text-on-brand' : 'border-line-control text-link'
                }`}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <FilterBar path={PATH} isFiltered={Boolean(filters.recherche)}>
        {tab ? <input type="hidden" name="type" value={tab} /> : null}
        <Input
          label="Nom, légende, texte alternatif ou transcription"
          name="recherche"
          type="search"
          defaultValue={filters.recherche}
          maxLength={MAX_SEARCH_LENGTH}
        />
      </FilterBar>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="@container flex min-w-0 flex-1 flex-col gap-6">
          {library.items.length === 0 ? (
            <p className="m-0">Aucun fichier à afficher.</p>
          ) : (
            <ul
              aria-label="Fichiers"
              // By the room left beside the detail, not by the width of the screen.
              className={`m-0 grid list-none grid-cols-2 gap-3 p-0 @files-3:grid-cols-3 @files-4:grid-cols-4 ${selected ? '' : '@files-6:grid-cols-6'}`}
            >
              {library.items.map((media) => (
                <MediaCard
                  key={media.id}
                  media={media}
                  selectHref={hrefOf(media.id)}
                  isSelected={media.id === selected?.id}
                />
              ))}
            </ul>
          )}
          <Pagination list={library} path={PATH} filters={filters} unit="Fichiers" />
        </div>
        {selected ? (
          <div className="lg:w-1/3 lg:shrink-0">
            <MediaDetail media={selected} list={listQuery} headingLevel={2} />
          </div>
        ) : null}
      </div>
    </>
  );
}
