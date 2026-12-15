import type { Report } from '../report.ts';
import { SiteRefusal } from '../site.ts';
import type { ResolvedLink } from './content.ts';
import type { MediaCopier } from './media.ts';
import { isFormerSite, WORDPRESS_URL, type WordPress } from './read.ts';
import type { SiteApi } from './site-api.ts';
import { ACTIONS, PAGES, SCHOOLS } from './tables.ts';

/** Where a former address leads. */
export interface Address {
  target: string;
  /** The content that must be published for `target` to answer, like `news:rentree`. */
  needs?: string;
  /** Where it leads for now while that content is a draft. */
  meanwhile?: string;
}

const NEWS_LIST = '/actualites';
const AGENDA = '/agenda';
const PAST = '/agenda?quand=passes';

/** The path of a former address as the site compares it: decoded, lower case, no final slash. */
export function formerPath(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address, WORDPRESS_URL);
  } catch {
    return null;
  }
  if (!isFormerSite(url)) return null;
  try {
    return decodeURIComponent(url.pathname).toLowerCase().replace(/\/+$/, '') || '/';
  } catch {
    return null;
  }
}

/** What a category of the WordPress becomes: a filter of the news list, or the whole list. */
const CATEGORY_FILTERS: Record<string, string> = {
  actions: '/actions',
  etablissements: '/etablissements',
  'ecoles-maternelles': '/etablissements?type=maternelles',
  'ecoles-elementaires': '/etablissements?type=elementaires',
  colleges: '/etablissements?type=colleges',
  lycee: '/etablissements?type=lycees',
  ...Object.fromEntries(
    ACTIONS.flatMap(({ slug, categories }) => categories.map((category) => [category, `${NEWS_LIST}?action=${slug}`])),
  ),
  ...Object.fromEntries(
    SCHOOLS.flatMap(({ slug, categories }) => categories.map((category) => [category, `${NEWS_LIST}?etablissement=${slug}`])),
  ),
};

const EVENT_CATEGORY_FILTERS: Record<string, string> = Object.fromEntries(
  ACTIONS.flatMap(({ slug, eventCategories }) => eventCategories.map((category) => [category, `${AGENDA}?action=${slug}`])),
);

/** Addresses that are in no list of the WordPress. */
const FIXED: Record<string, string> = {
  '/': '/',
  '/category': NEWS_LIST,
  '/tag': NEWS_LIST,
  '/feed': NEWS_LIST,
  '/events': AGENDA,
  '/events/liste': AGENDA,
  '/events/mois': AGENDA,
  '/events/aujourdhui': AGENDA,
  '/event': AGENDA,
  '/etablissement': '/etablissements',
  '/elu-etablissement': '/etablissements',
};

/**
 * Every former address and its new one. Addresses the site keeps as they are (`/adhesion`,
 * `/actualites`) are there too: links need them, redirects leave them out. The pages of elected
 * parents are left out, since their addresses are names and the list of redirects is public.
 */
export function addressBook(source: WordPress): { book: Map<string, Address>; unknown: string[] } {
  const book = new Map<string, Address>();
  const add = (link: string, address: Address) => {
    const path = formerPath(link);
    if (path) book.set(path, address);
  };

  for (const [path, target] of Object.entries(FIXED)) add(path, { target });
  for (const { paths, target, needs, meanwhile } of PAGES) {
    for (const path of paths) add(path, { target, ...(needs && { needs }), ...(meanwhile && { meanwhile }) });
  }
  for (const { path, slug } of ACTIONS) {
    add(path, { target: `/actions/${slug}`, needs: `action:${slug}`, meanwhile: '/actions' });
  }
  for (const { slug, former } of SCHOOLS) {
    for (const school of former) {
      add(`/etablissement/${school}/`, { target: `/etablissements/${slug}`, needs: `school:${slug}`, meanwhile: '/etablissements' });
    }
  }
  for (const { link, slug } of source.categories) add(link, { target: CATEGORY_FILTERS[slug] ?? NEWS_LIST });
  for (const { link } of source.tags) add(link, { target: NEWS_LIST });
  for (const { link, slug } of source.posts) {
    add(link, { target: `/actualites/${slug}`, needs: `news:${slug}`, meanwhile: NEWS_LIST });
  }
  for (const { url, slug } of source.events) add(url, { target: `/agenda/${slug}`, needs: `event:${slug}`, meanwhile: PAST });
  for (const { url } of source.venues) add(url, { target: AGENDA });

  // The sitemaps list a few addresses the API does not: hidden events, lists of elected parents.
  const unknown: string[] = [];
  for (const address of source.sitemaps) {
    const path = formerPath(address);
    if (!path || book.has(path)) continue;
    const category = path.match(/^\/events\/categorie\/(?:.+\/)?([^/]+)$/)?.[1];
    if (category) book.set(path, { target: EVENT_CATEGORY_FILTERS[category] ?? AGENDA });
    else if (path.startsWith('/event/')) book.set(path, { target: PAST });
    else if (path.startsWith('/elu-etablissement/')) book.set(path, { target: '/etablissements' });
    else unknown.push(path);
  }
  return { book, unknown };
}

const MALFORMED: ResolvedLink = { href: null, problem: 'malformed link, its text kept' };

/** The link of a body, as the new site writes it; the files it names must be copied first. */
export function linkResolver(book: Map<string, Address>, media: MediaCopier): (href: string) => ResolvedLink {
  return (href) => {
    const value = href.trim();
    if (value === '' || value.startsWith('#')) return { href: null, problem: 'link within the page, its text kept' };
    if (/^mailto:/i.test(value)) {
      const address = `mailto:${value.slice(7)}`;
      return /^mailto:[^\s@]+@[^\s@]+$/.test(address) ? { href: address } : MALFORMED;
    }
    let url: URL;
    try {
      url = new URL(value, WORDPRESS_URL);
    } catch {
      return MALFORMED;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return MALFORMED;

    if (isFormerSite(url)) {
      const path = formerPath(url.href);
      if (path?.startsWith('/wp-content/')) {
        const file = media.copied(url.href);
        if (!file) return { href: null, problem: 'link to a file not copied, its text kept' };
        return { href: `/api/media/${file.siteId}/file`, ...(file.isDocument && { documentId: file.siteId }) };
      }
      const address = path ? book.get(path) : undefined;
      return address ? { href: address.target } : { href: null, problem: 'link to an unknown former page, its text kept' };
    }
    if (!url.hostname.includes('.')) return MALFORMED;
    if (url.protocol === 'https:') return { href: url.href };
    url.protocol = 'https:';
    return { href: url.href, problem: 'http link, now https: to check' };
  };
}

interface Row {
  source: string;
  target: string;
  permanent: boolean;
}

const BATCH = 500;

/**
 * One redirect per former address that moved. While a content is a draft, its address leads to
 * its list by a temporary redirect, which a later run makes permanent once it is published: a
 * browser would keep a permanent one.
 */
export function redirectRows(
  book: Map<string, Address>,
  files: Iterable<[path: string, siteId: string]>,
  published: ReadonlySet<string>,
): Row[] {
  const rows: Row[] = [];
  for (const [source, { target, needs, meanwhile }] of book) {
    const isLive = !needs || published.has(needs);
    const reached = isLive ? target : (meanwhile ?? '/');
    if (source !== '/' && reached !== source) rows.push({ source, target: reached, permanent: isLive });
  }
  for (const [source, siteId] of files) rows.push({ source, target: `/api/media/${siteId}/file`, permanent: true });
  return rows;
}

/** Adds what is missing, completes the temporary ones, and leaves what an administrator changed. */
export async function writeRedirects(rows: Row[], site: SiteApi, report: Report): Promise<void> {
  const kind = 'redirects';
  const stored = await site.listAll<Row & { id: string }>('/api/redirects');
  const existing = new Map(stored.map((redirect) => [redirect.source, redirect]));
  const missing: Row[] = [];
  report.count(kind, 'read', rows.length);
  for (const row of rows) {
    const before = existing.get(row.source);
    if (!before) missing.push(row);
    else if (before.target === row.target && before.permanent === row.permanent) report.count(kind, 'skipped');
    else if (before.permanent) {
      report.count(kind, 'skipped');
      report.list(kind, before.id, 'kept as it is on the site: its destination differs');
    } else {
      await site.patch(`/api/redirects/${before.id}`, { target: row.target, permanent: row.permanent });
      report.count(kind, 'updated');
    }
  }

  for (let start = 0; start < missing.length; start += BATCH) {
    const items = missing.slice(start, start + BATCH);
    try {
      await site.post('/api/redirects/batch', { items });
      report.count(kind, 'created', items.length);
    } catch (error) {
      if (!(error instanceof SiteRefusal)) throw error;
      // All or none: one by one, so that a single refusal does not cost the others.
      for (const [index, item] of items.entries()) {
        try {
          await site.post('/api/redirects', item);
          report.count(kind, 'created');
        } catch (refusal) {
          if (!(refusal instanceof SiteRefusal)) throw refusal;
          report.refused(kind, `row ${start + index + 1}`, `${refusal.status} ${refusal.code}`);
        }
      }
    }
  }
}
