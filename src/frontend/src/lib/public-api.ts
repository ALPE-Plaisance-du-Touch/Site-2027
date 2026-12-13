import 'server-only';
import { updateTag } from 'next/cache';
import { redirect } from 'next/navigation';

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

/**
 * Reads what everyone may see, through the cache. Nothing of the visitor goes with it: no cookie,
 * so that one answer serves everybody. A missing content leads to the site's « introuvable » page;
 * any other failure to the error page, never to a blank page.
 */
export async function readPublic<Data>(path: `/api/public/${string}`): Promise<Data> {
  const tags = CONTENTS_OF_READ[firstSegment(path, '/api/public/')];
  if (!tags) throw new Error(`No cache tags for ${path}`);
  const response = await fetch(`${BACKEND_URL}${path}`, {
    next: { revalidate: PUBLIC_CACHE_SECONDS, tags: tags.map(tagOf) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) redirect(MISSING_PATH);
  if (!response.ok) throw new Error(`Public read failed: status ${response.status}`);
  return (await response.json()) as Data;
}
