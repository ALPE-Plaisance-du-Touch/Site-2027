import 'server-only';
import { unstable_cache, updateTag } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
const TIMEOUT_MS = 10_000;

/**
 * How long a public read may be served from the cache. The back-office refreshes what it changes
 * at once; this bounds the delay for writes made by programs (API tokens, MCP) and for contents
 * whose publication date comes while they are cached.
 */
export const PUBLIC_CACHE_SECONDS = 300;

/** Where a missing content leads: src/proxy.ts answers this page with a 404. */
export const MISSING_PATH = '/introuvable';

/** Where a visitor beyond the limit of the API is told to wait: src/proxy.ts answers it with a 429. */
export const TOO_MANY_PATH = '/trop-de-demandes';

/** What a public read may contain, each refreshed by the writes to it. */
type PublicTag =
  | 'pages'
  | 'actions'
  | 'news'
  | 'events'
  | 'places'
  | 'schools'
  | 'team'
  | 'years'
  | 'settings'
  | 'media';

const tagOf = (tag: PublicTag) => `public:${tag}`;

/** What each public route shows, by the first segment of its address under /api/public. */
const CONTENTS_OF_READ: Record<string, readonly PublicTag[]> = {
  pages: ['pages', 'media'],
  actions: ['actions', 'news', 'events', 'places', 'schools', 'media'],
  news: ['news', 'actions', 'schools', 'media'],
  events: ['events', 'actions', 'places', 'media'],
  schools: ['schools', 'news', 'actions', 'media'],
  team: ['team', 'years', 'settings', 'schools', 'media'],
  membership: ['years'],
  settings: ['settings'],
  sitemap: ['pages', 'actions', 'news', 'events', 'schools'],
};

/** What a write changes, by the first segment of its address under /api. */
const CONTENTS_OF_WRITE: Record<string, readonly PublicTag[]> = {
  pages: ['pages'],
  actions: ['actions'],
  news: ['news'],
  events: ['events'],
  places: ['places'],
  schools: ['schools'],
  // A school's page shows its representatives.
  elections: ['schools'],
  mandates: ['team'],
  guardians: ['team'],
  // The photo and the consent of a person's mandates.
  accounts: ['team'],
  'my-account': ['team'],
  'school-years': ['years'],
  media: ['media'],
  settings: ['settings'],
};

const firstSegment = (path: string, prefix: string) => path.slice(prefix.length).split(/[/?]/)[0] ?? '';

/**
 * After a write from a Server Action: the public reads that show what it changed are fetched
 * again on the next visit.
 */
export function refreshPublicReads(path: `/api/${string}`): void {
  for (const tag of CONTENTS_OF_WRITE[firstSegment(path, '/api/')] ?? []) updateTag(tagOf(tag));
}

/** The content asked for does not exist: an answer, never kept in the cache. */
class MissingContent extends Error {}

/** The visitor's address made too many calls in a minute. */
class TooManyCalls extends Error {}

/**
 * One read, kept for everybody. The API limits reads by address: the visitor's goes with the
 * request, or all visitors together would share one limit. It is left out of the cache key on
 * purpose, since the answer does not depend on it; as a `fetch` header it would give each visitor
 * a cache of their own. `cache` reads once what a page and its metadata both ask for.
 */
const readOnce = cache(async (path: `/api/public/${string}`): Promise<unknown> => {
  const tags = CONTENTS_OF_READ[firstSegment(path, '/api/public/')];
  if (!tags) throw new Error(`No cache tags for ${path}`);
  const visitor = (await headers()).get('x-forwarded-for');
  const read = unstable_cache(
    async () => {
      const response = await fetch(`${BACKEND_URL}${path}`, {
        headers: visitor ? { 'x-forwarded-for': visitor } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404) throw new MissingContent();
      if (response.status === 429) throw new TooManyCalls();
      if (!response.ok) throw new Error(`Public read failed: status ${response.status}`);
      return (await response.json()) as unknown;
    },
    [BACKEND_URL, path],
    { revalidate: PUBLIC_CACHE_SECONDS, tags: tags.map(tagOf) },
  );
  return read();
});

/**
 * Reads what everyone may see, through the cache. No cookie goes with it, so that one answer
 * serves everybody. A missing content leads to the site's « introuvable » page, too many calls to
 * the page that says to wait; any other failure to the error page, never to a blank page.
 */
export async function readPublic<Data>(path: `/api/public/${string}`): Promise<Data> {
  let data: unknown;
  try {
    data = await readOnce(path);
  } catch (error) {
    if (error instanceof MissingContent) redirect(MISSING_PATH);
    if (error instanceof TooManyCalls) redirect(TOO_MANY_PATH);
    throw error;
  }
  return data as Data;
}
