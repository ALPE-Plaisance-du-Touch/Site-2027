import { setTimeout as wait } from 'node:timers/promises';

/** An answer of the site that refuses a row: its status and error code, never its message. */
export class SiteRefusal extends Error {
  override name = 'SiteRefusal';
  readonly status: number;
  readonly code: string;

  constructor(method: string, path: string, status: number, code: string) {
    super(`${method} ${path}: ${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

/** The site cannot be reached, or is not the one the run was meant for: the run stops. */
export class SiteUnavailable extends Error {
  override name = 'SiteUnavailable';
}

export interface SiteOptions {
  url: string;
  token: string;
  fetch?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<unknown>;
  /** Waits before giving up on a site that keeps failing or limiting. */
  maxAttempts?: number;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface Page<Item> {
  items: Item[];
  total: number;
}

// The request never left this computer: sending it again cannot write twice.
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);
const RETRY_LATER = new Set([502, 503, 504]);
const DEFAULT_RATE_WAIT = 5_000;
const LONGEST_WAIT = 120_000;
const PAGE_SIZE = 100;

/**
 * Writes to the site through its API with a token. Waits what a 429 asks, retries a failure
 * that cannot have written, and turns every other refusal into a `SiteRefusal` the run reports.
 */
export class Site {
  readonly url: string;
  readonly #token: string;
  readonly #fetch: typeof fetch;
  readonly #sleep: (milliseconds: number) => Promise<unknown>;
  readonly #maxAttempts: number;

  constructor(options: SiteOptions) {
    this.url = new URL(options.url).origin;
    this.#token = options.token;
    this.#fetch = options.fetch ?? fetch;
    this.#sleep = options.sleep ?? wait;
    this.#maxAttempts = options.maxAttempts ?? 20;
  }

  /**
   * Refuses to go on unless `/api/health` of this very address answers the version the run
   * was rehearsed against. Redirects are never followed, so another host cannot answer.
   */
  async checkTarget(expectedVersion: string): Promise<void> {
    const health = await this.call<{ version?: unknown }>('GET', '/api/health').catch((error) => {
      throw new SiteUnavailable(`${this.url} is not the site expected: ${describe(error)}`);
    });
    if (health.version !== expectedVersion) {
      throw new SiteUnavailable(
        `${this.url} runs version ${String(health.version)}, not ${expectedVersion}: the run stops before writing`,
      );
    }
  }

  get<T>(path: string): Promise<T> {
    return this.call<T>('GET', path);
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>('POST', path, body);
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>('PATCH', path, body);
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>('PUT', path, body);
  }

  /** Every item of a paginated list, page after page. */
  async listAll<Item>(path: string, query: Record<string, string> = {}): Promise<Item[]> {
    const items: Item[] = [];
    for (let page = 1; ; page += 1) {
      const search = new URLSearchParams({ ...query, page: String(page), pageSize: String(PAGE_SIZE) });
      const answer = await this.get<Page<Item>>(`${path}?${search}`);
      items.push(...answer.items);
      if (answer.items.length === 0 || items.length >= answer.total) return items;
    }
  }

  async call<T>(method: Method, path: string, body?: unknown): Promise<T> {
    if (!path.startsWith('/')) throw new Error('a path starts with "/"');
    // A query may hold a searched name: messages show the path alone.
    // So may a segment: the key of a channel's participant is made of a phone number.
    const shown = path
      .split('?')[0]!
      .replace(/\/(?![0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\/|$))[^/]*(?:%|\d{9})[^/]*/g, '/…');
    const headers: Record<string, string> = { authorization: `Bearer ${this.#token}`, accept: 'application/json' };
    let payload: RequestInit['body'];
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    for (let attempt = 1; ; attempt += 1) {
      const last = attempt >= this.#maxAttempts;
      let response: Response;
      try {
        response = await this.#fetch(this.url + path, {
          method,
          headers,
          ...(payload === undefined ? {} : { body: payload }),
          redirect: 'manual',
        });
      } catch (error) {
        if (last || !(method === 'GET' || NOT_SENT.has(causeCode(error)))) {
          throw new SiteUnavailable(`${method} ${shown}: ${describe(error)}`);
        }
        await this.#sleep(backoff(attempt));
        continue;
      }

      if (response.status === 429 && !last) {
        await response.body?.cancel();
        await this.#sleep(retryAfter(response.headers.get('retry-after')));
        continue;
      }
      // A gateway that failed may have passed a write on: only a read is safe to send again.
      if (RETRY_LATER.has(response.status) && !last && (method === 'GET' || response.status === 503)) {
        await response.body?.cancel();
        await this.#sleep(backoff(attempt));
        continue;
      }
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        throw new SiteUnavailable(`${method} ${shown}: redirected elsewhere (${response.status})`);
      }
      if (response.status === 401) {
        await response.body?.cancel();
        throw new SiteUnavailable(`${method} ${shown}: the token is refused (401)`);
      }

      const text = await response.text();
      const parsed = parse(text);
      if (response.ok) return parsed as T;
      const code = typeof parsed === 'object' && parsed !== null && 'error' in parsed ? String(parsed.error) : '';
      throw new SiteRefusal(method, shown, response.status, /^[a-z_]+$/i.test(code) ? code : `http_${response.status}`);
    }
  }
}

/** Milliseconds a 429 asks to wait, from seconds or a date; bounded so a run never hangs. */
export function retryAfter(header: string | null, now = Date.now()): number {
  if (header === null || header.trim() === '') return DEFAULT_RATE_WAIT;
  const seconds = Number(header);
  const milliseconds = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now;
  if (Number.isNaN(milliseconds)) return DEFAULT_RATE_WAIT;
  return Math.min(Math.max(milliseconds, 0), LONGEST_WAIT);
}

function backoff(attempt: number): number {
  return Math.min(1000 * 2 ** (attempt - 1), 30_000);
}

function parse(text: string): unknown {
  if (text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function causeCode(error: unknown): string {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return typeof cause?.code === 'string' ? cause.code : '';
}

function describe(error: unknown): string {
  if (error instanceof SiteRefusal || error instanceof SiteUnavailable) return error.message;
  return causeCode(error) || (error instanceof Error ? error.name : 'unknown error');
}
