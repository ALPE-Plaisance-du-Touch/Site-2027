import type { SiteApi, Stored } from './site-api.ts';

type Row = Stored & Record<string, unknown>;

/**
 * An empty site kept in memory, for a dry run: the whole migration goes through it, and nothing
 * is sent anywhere. It refuses nothing: refusals are for the rehearsal to find.
 */
export function drySite(): SiteApi {
  const lists = new Map<string, Row[]>();
  let last = 0;

  const listOf = (path: string): Row[] => {
    const name = path.split(/[/?]/)[2] ?? '';
    let rows = lists.get(name);
    if (!rows) lists.set(name, (rows = []));
    return rows;
  };
  const find = (path: string) => listOf(path).find(({ id }) => id === path.split('/')[3]);
  const add = (path: string, body: unknown): Row => {
    const fields = body instanceof FormData ? {} : (body as Partial<Row>);
    const parent = listOf(path).find(({ id }) => id === fields.parentId);
    const row: Row = { slug: '', ...fields, id: `dry-${(last += 1)}`, state: 'DRAFT' };
    row.path = `${String(parent?.path ?? '')}/${row.slug}`;
    listOf(path).push(row);
    return row;
  };

  return {
    get: async <T>(path: string) => ({ items: listOf(path) }) as T,
    listAll: async <Item>(path: string, query: Record<string, string> = {}) =>
      (query.when === 'upcoming' ? [] : [...listOf(path)]) as Item[],
    patch: async <T>(path: string, body: unknown) => Object.assign(find(path) ?? {}, body) as T,
    post: async <T>(path: string, body: unknown) => {
      const row = find(path);
      if (row) return Object.assign(row, { state: path.endsWith('/publish') ? 'PUBLISHED' : 'DRAFT' }) as T;
      if (!path.endsWith('/batch')) return add(path, body) as T;
      return { count: (body as { items: object[] }).items.map((item) => add(path, item)).length } as T;
    },
  };
}
