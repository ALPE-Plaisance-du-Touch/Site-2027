import { setTimeout as wait } from 'node:timers/promises';
import { defaultTreeAdapter as tree, parse, parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

/** The site being replaced. Everything taken from it is public: no account, no password. */
export const WORDPRESS_URL = 'https://alpe-plaisance.org';

interface Rendered {
  rendered: string;
}

interface Entry {
  id: number;
  slug: string;
  link: string;
}

export interface WpPage extends Entry {
  title: Rendered;
  content: Rendered;
}

export interface WpPost extends WpPage {
  date_gmt: string;
  excerpt: Rendered;
  featured_media: number;
  categories: number[];
}

export interface WpMedia {
  id: number;
  source_url: string;
  mime_type: string;
  alt_text: string;
  caption?: Rendered;
  media_details?: { filesize?: number; original_image?: string; sizes?: Record<string, { source_url?: string }> };
}

export interface WpVenue {
  id: number;
  slug: string;
  url: string;
  venue: string;
  address?: string;
  zip?: string;
  city?: string;
}

export interface WpEvent {
  id: number;
  slug: string;
  url: string;
  title: string;
  description: string;
  date_utc: string;
  all_day: boolean;
  start_date: string;
  end_date: string;
  utc_start_date: string;
  utc_end_date: string;
  website?: string;
  image: { id: number } | false;
  categories: { slug: string }[];
  venue: WpVenue | [];
}

export interface WpSchool extends Entry {
  featured_media: number;
  /** What its public page shows under each heading of « Informations générales ». */
  details: Record<string, Detail>;
}

export interface Detail {
  text: string;
  hrefs: string[];
}

export interface WordPress {
  pages: WpPage[];
  posts: WpPost[];
  categories: Entry[];
  tags: Entry[];
  media: WpMedia[];
  schools: WpSchool[];
  events: WpEvent[];
  venues: WpVenue[];
  /** Every address of its sitemaps: what the redirects must cover. */
  sitemaps: string[];
}

export type Download = (url: string) => Promise<Uint8Array<ArrayBuffer>>;

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.ChildNode;

const ATTEMPTS = 4;

/** A GET that insists a little: the former site is slow at times. Redirects to elsewhere are refused. */
async function fetchOk(url: string, get: typeof fetch): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await get(url, { headers: { 'user-agent': 'site-migration/1.0' } }).catch(() => null);
    if (response?.ok && isFormerSite(new URL(response.url || url))) return response;
    await response?.body?.cancel();
    if (attempt === ATTEMPTS || (response && response.status < 500 && response.status !== 429)) {
      throw new Error(`the WordPress did not answer ${new URL(url).pathname} (${response?.status ?? 'network'})`);
    }
    await wait(1000 * 2 ** attempt);
  }
}

export const isFormerSite = (url: URL): boolean => /^(?:www\.|site2022\.)?alpe-plaisance\.org$/i.test(url.hostname);

export const downloadWith =
  (get: typeof fetch = fetch): Download =>
  async (url) => {
    if (!isFormerSite(new URL(url))) throw new Error('only files of the former site are copied');
    return new Uint8Array(await (await fetchOk(url, get)).arrayBuffer());
  };

export async function readWordPress(get: typeof fetch = fetch): Promise<WordPress> {
  const all = async <Item>(path: string, field?: string): Promise<Item[]> => {
    const items: Item[] = [];
    for (let page = 1; ; page += 1) {
      const query = `${path.includes('?') ? '&' : '?'}per_page=${field ? 50 : 100}&page=${page}`;
      const response = await fetchOk(`${WORDPRESS_URL}/wp-json${path}${query}`, get);
      const body = (await response.json()) as Record<string, unknown>;
      items.push(...((field ? body[field] : body) as Item[]));
      const pages = Number(response.headers.get('x-wp-totalpages') ?? body.total_pages ?? 1);
      if (page >= pages) return items;
    }
  };
  const text = async (url: string) => (await fetchOk(url, get)).text();

  const schools = await all<Omit<WpSchool, 'details'>>('/wp/v2/etablissement');
  const detailed: WpSchool[] = [];
  for (const school of schools) detailed.push({ ...school, details: schoolDetails(await text(school.link)) });

  const sitemaps: string[] = [];
  for (const map of locations(await text(`${WORDPRESS_URL}/sitemap_index.xml`))) {
    sitemaps.push(...locations(await text(map)));
  }

  return {
    pages: await all('/wp/v2/pages'),
    posts: await all('/wp/v2/posts'),
    categories: await all('/wp/v2/categories'),
    tags: await all('/wp/v2/tags'),
    media: await all('/wp/v2/media'),
    schools: detailed,
    events: await all('/tribe/events/v1/events?start_date=2000-01-01&end_date=2040-01-01', 'events'),
    venues: await all('/tribe/events/v1/venues', 'venues'),
    sitemaps,
  };
}

const locations = (xml: string) => [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map((match) => plainText(match[1]!));

/** The text of a fragment of HTML, entities decoded, on one line. */
export function plainText(html: string): string {
  let text = '';
  const visit = (nodes: Node[]) => {
    for (const node of nodes) {
      if (tree.isTextNode(node)) text += node.value;
      else if (tree.isElementNode(node)) visit(node.childNodes);
    }
  };
  visit(parseFragment(html).childNodes);
  return text.replace(/\s+/g, ' ').trim();
}

const HEADING = /^h[1-6]$/;
const DETAILS_TITLE = 'informations générales';

/** Heading by heading, what a school's page shows between « Informations générales » and the next title. */
export function schoolDetails(html: string): Record<string, Detail> {
  const details: Record<string, Detail> = {};
  let inside = false;
  let current: Detail | undefined;
  const textOf = (element: Element): string =>
    element.childNodes
      .map((node) => (tree.isTextNode(node) ? node.value : tree.isElementNode(node) ? textOf(node) : ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();

  const visit = (nodes: Node[]) => {
    for (const node of nodes) {
      if (tree.isTextNode(node)) {
        if (current) current.text += node.value.replace(/\s+/g, ' ');
        continue;
      }
      if (!tree.isElementNode(node) || ['script', 'style', 'noscript', 'svg'].includes(node.tagName)) continue;
      if (HEADING.test(node.tagName)) {
        const title = textOf(node);
        if (node.tagName < 'h3') {
          inside = title.toLowerCase() === DETAILS_TITLE;
          current = undefined;
        } else if (inside) {
          current = details[title] ??= { text: '', hrefs: [] };
        }
        continue;
      }
      const href = node.tagName === 'a' ? node.attrs.find(({ name }) => name === 'href')?.value : undefined;
      if (current && href) current.hrefs.push(href);
      visit(node.childNodes);
      if (current && ['br', 'p', 'div', 'li'].includes(node.tagName)) current.text += '\n';
    }
  };
  visit(parse(html).childNodes);

  for (const detail of Object.values(details)) {
    detail.text = detail.text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n');
  }
  return details;
}
