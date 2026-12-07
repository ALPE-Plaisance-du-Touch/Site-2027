import type { FastifyInstance } from 'fastify';
import type { Access } from '../auth/access.js';
import type { Scope } from '../auth/scopes.js';

/** A route open to API tokens, with what an agent needs to call it. */
export interface CatalogRoute {
  method: string;
  /** Like /api/accounts/:id */
  path: string;
  access: Access;
  scope: Scope;
  summary: string | undefined;
  description: string | undefined;
  params?: unknown;
  querystring?: unknown;
  body?: unknown;
}

/**
 * Collects the routes that declare a scope, and only those, as they are registered. Call it
 * before registering any route.
 */
export function collectCatalog(app: FastifyInstance): CatalogRoute[] {
  const catalog: CatalogRoute[] = [];
  app.addHook('onRoute', ({ method, url, config, schema }) => {
    if (!config?.access || !config.scope) return;
    // Under a prefix, Fastify registers "/" twice: with and without the final slash.
    const path = url.replace(/\/$/, '');
    for (const verb of [method].flat()) {
      if (verb === 'HEAD') continue;
      if (catalog.some((route) => route.method === verb && route.path === path)) continue;
      catalog.push({
        method: verb,
        path,
        access: config.access,
        scope: config.scope,
        summary: schema?.summary,
        description: schema?.description,
        params: schema?.params,
        querystring: schema?.querystring,
        body: schema?.body,
      });
    }
  });
  return catalog;
}

function fillPath(pattern: string, segments: string[]): string | null {
  const expected = pattern.split('/');
  if (expected.length !== segments.length) return null;
  const filled: string[] = [];
  for (const [index, part] of expected.entries()) {
    const segment = segments[index] ?? '';
    if (part.startsWith(':') ? segment === '' : segment !== part) return null;
    filled.push(encodeURIComponent(segment));
  }
  return filled.join('/');
}

/**
 * The address to call for what an agent asked, or null when no route of the catalogue matches.
 * It is rebuilt from the decoded path: an encoded path cannot mean one route here and another
 * one to the router.
 */
export function resolveUrl(
  catalog: CatalogRoute[],
  method: string,
  path: string,
  query: Record<string, string | number | boolean> = {},
): string | null {
  let url: URL;
  let segments: string[];
  try {
    url = new URL(path, 'http://internal.invalid');
    segments = url.pathname.replace(/\/$/, '').split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));

  for (const route of catalog) {
    const filled = route.method === method ? fillPath(route.path, segments) : null;
    if (filled) return filled + url.search;
  }
  return null;
}
