import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const TOKEN = 'alpe_invented-token-for-the-tests-only';
export const VERSION = '0.5.0';

export interface FakeSite {
  url: string;
  /** Rows created, by slug, in the order they came. */
  created: Map<string, string>;
  /** Requests received, rate-limited ones included. */
  requests: string[];
  close: () => Promise<void>;
}

export interface FakeSiteOptions {
  /** Answers 429 to every n-th request. */
  limitEvery?: number;
  retryAfter?: string;
  version?: string;
  handle?: (request: IncomingMessage, response: ServerResponse) => boolean;
}

/** A site API on a free local port: health, and a list of « things » with unique slugs. */
export async function startFakeSite(options: FakeSiteOptions = {}): Promise<FakeSite> {
  const created = new Map<string, string>();
  const requests: string[] = [];

  const server = createServer(async (request, response) => {
    requests.push(`${request.method} ${request.url}`);
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      response.writeHead(status, { 'content-type': 'application/json', ...headers });
      response.end(JSON.stringify(body));
    };
    let text = '';
    for await (const chunk of request) text += chunk;

    if (options.handle?.(request, response)) return;
    if (options.limitEvery && requests.length % options.limitEvery === 0) {
      return send(429, { error: 'rate_limited', message: 'Too many requests' }, { 'retry-after': options.retryAfter ?? '1' });
    }
    if (request.headers.authorization !== `Bearer ${TOKEN}`) {
      return send(401, { error: 'unauthorized', message: 'Sign in' });
    }
    if (request.method === 'GET' && request.url === '/api/health') {
      return send(200, { status: 'ok', version: options.version ?? VERSION, commit: null });
    }
    if (request.method === 'POST' && request.url === '/api/things') {
      const { slug } = JSON.parse(text) as { slug?: string };
      if (!slug) return send(400, { error: 'invalid_body', message: 'slug: required' });
      if (created.has(slug)) return send(409, { error: 'slug_taken', message: 'Taken' });
      const id = `site-${created.size + 1}`;
      created.set(slug, id);
      return send(201, { id, slug });
    }
    if (request.method === 'GET' && request.url?.startsWith('/api/things?')) {
      const query = new URL(request.url, 'http://x').searchParams;
      const page = Number(query.get('page'));
      const pageSize = Number(query.get('pageSize'));
      const all = [...created].map(([slug, id]) => ({ id, slug }));
      return send(200, { items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize });
    }
    send(404, { error: 'not_found', message: 'Not found' });
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    created,
    requests,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
}
