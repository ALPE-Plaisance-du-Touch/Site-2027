/**
 * The former addresses of the site, answered by `proxy.ts` before any page. The list is read from
 * the API and kept in memory; it is read again after `REFRESH_MS`, or at once after a write from
 * the back-office. When the API cannot be reached, the last list known keeps answering.
 *
 * No `server-only` or `next/cache` here: the proxy imports this module.
 */

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
// As long as a public read is cached (PUBLIC_CACHE_SECONDS in public-api.ts).
const REFRESH_MS = 300_000;
// A failed read is tried again this soon, so that a restart of the API is caught up quickly.
const RETRY_MS = 30_000;
// Every page waits for a read: it must give up fast.
const TIMEOUT_MS = 2_000;

export interface Redirect {
  target: string;
  permanent: boolean;
}

interface State {
  list: Map<string, Redirect>;
  nextReadAt: number;
  reading?: Promise<void>;
}

// Shared by every bundle of the server, so that a Server Action reaches the proxy's copy.
const STATE_KEY = Symbol.for('alpe-site.redirects');

function state(): State {
  const global = globalThis as typeof globalThis & { [STATE_KEY]?: State };
  global[STATE_KEY] ??= { list: new Map(), nextReadAt: 0 };
  return global[STATE_KEY];
}

/**
 * The path as the backend stores a source (content/redirects.ts): decoded, lower case, without a
 * final slash. Null when it cannot be read.
 */
export function normalisePath(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  path = path.toLowerCase().replace(/\/+$/, '');
  return path === '' ? '/' : path;
}

async function read(current: State): Promise<void> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/public/redirects`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const { items } = (await response.json()) as { items: (Redirect & { source: string })[] };
    current.list = new Map(items.map(({ source, target, permanent }) => [source, { target, permanent }]));
    current.nextReadAt = Date.now() + REFRESH_MS;
  } catch {
    // Nothing logged per request: the API being down shows in its own health check.
    current.nextReadAt = Date.now() + RETRY_MS;
  }
}

/** The redirect of a path, if any. */
export async function redirectOf(pathname: string): Promise<Redirect | undefined> {
  const current = state();
  if (Date.now() >= current.nextReadAt) {
    current.reading ??= read(current).finally(() => {
      current.reading = undefined;
    });
    await current.reading;
  }
  const path = normalisePath(pathname);
  return path ? current.list.get(path) : undefined;
}

/** After a write from the back-office: the next page reads the list again. */
export function refreshRedirects(): void {
  state().nextReadAt = 0;
}
