import type { SiteApi } from '../wordpress/site-api.ts';
import { SCHOOLS } from '../wordpress/tables.ts';

type Item = Record<string, unknown> & { id: string };

/**
 * A site kept in memory for a dry run, holding the schools the WordPress run leaves and nothing
 * else. It answers what the migration reads back, and refuses nothing: that is for the rehearsal.
 */
export function drySite(): SiteApi {
  const lists = new Map<string, Item[]>();
  let last = 0;
  const listOf = (name: string): Item[] => {
    let items = lists.get(name);
    if (!items) lists.set(name, (items = []));
    return items;
  };
  const add = (name: string, fields: object, first = {}): Item => {
    const item = { ...first, ...fields, id: `dry-${(last += 1)}` };
    listOf(name).push(item);
    return item;
  };
  for (const { slug, shortName, fullName } of SCHOOLS) {
    listOf('schools').push({ id: slug, shortName, fullName, helloAssoLabel: null, attachedTo: null });
  }

  /** The children of an item, named after their list, and the item as the site answers it. */
  const addUnder = (parent: Item, name: string, fields: object): Item => {
    const children = (parent[name] ??= []) as Item[];
    const place = children.length + 1;
    const rank = name === 'guardians' ? (place === 1 ? 'FIRST' : 'SECOND') : place;
    children.push({ ...fields, id: `dry-${(last += 1)}`, rank, position: place });
    return parent;
  };

  const post = (path: string, body: unknown): unknown => {
    const [, , name = '', id = '', child = ''] = path.split('/');
    const fields = (body ?? {}) as Record<string, unknown>;
    if (name === 'channels') {
      if (id !== 'sync') return { count: 1 };
      for (const { jid } of fields.items as { jid: string }[]) add('channels', { whatsappJid: jid });
      return { count: 1 };
    }
    if (name === 'attendance') return {};
    const parent = listOf(name).find((item) => item.id === id);
    if (parent && child === 'publish') return parent;
    if (parent) return addUnder(parent, child, fields);
    if (name === 'elections') return add(name, fields, { school: { id: fields.schoolId } });
    return add(name, fields);
  };

  return {
    get: async <T>(path: string) => {
      const { pathname, searchParams } = new URL(path, 'http://dry.test');
      const year = searchParams.get('year');
      const items = listOf(pathname.split('/')[2] ?? '');
      return { items: year ? items.filter(({ firstYear }) => firstYear === Number(year)) : [...items] } as T;
    },
    listAll: async <Row>(path: string, query: Record<string, string> = {}) =>
      listOf(path.split('/')[2] ?? '').filter(
        ({ firstYear }) => query.when !== 'upcoming' && (!query.year || firstYear === Number(query.year)),
      ) as unknown[] as Row[],
    post: async <T>(path: string, body: unknown) => post(path, body) as T,
    patch: async <T>(path: string, body: unknown) => {
      const [, , name = '', id = ''] = path.split('/');
      return Object.assign(listOf(name).find((item) => item.id === id) ?? {}, body) as T;
    },
  };
}
