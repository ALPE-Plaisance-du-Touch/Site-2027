import type { Journal, Written } from '../journal.ts';
import type { Report } from '../report.ts';
import type { Site } from '../site.ts';
import { convert, filesIn, type ResolvedLink, type RichContent } from './content.ts';
import type { MediaCopier } from './media.ts';
import type { WordPress } from './read.ts';

/** What a run asks of the site: the real one, or the one of a dry run. */
export type SiteApi = Pick<Site, 'get' | 'post' | 'patch' | 'listAll'>;

export interface Context {
  source: WordPress;
  site: SiteApi;
  journal: Journal;
  report: Report;
  media: MediaCopier;
  link: (href: string) => ResolvedLink;
}

/** A content the site holds, as its lists give it. */
export interface Stored {
  id: string;
  slug: string;
  state: 'DRAFT' | 'PUBLISHED';
}

export interface Body {
  content: RichContent;
  /** An image it shows has no alternative text: the site refuses to publish it. */
  lacksAltText: boolean;
}

/** What the report says of a content the site would refuse to publish. */
export const NO_ALT_TEXT = 'draft: image without alternative text';

/** Copies the files of a body, then converts it; what an editor should check goes in the report. */
export async function importBody(context: Context, kind: string, sourceId: number, html: string): Promise<Body> {
  const { media, report } = context;
  const files = filesIn(html);
  let lacksAltText = false;
  for (const { url } of files.images) {
    const file = await media.copy(url, kind, sourceId);
    if (file && !media.hasAltText(url)) lacksAltText = true;
  }
  for (const href of files.links) if (media.isFile(href)) await media.copy(href, kind, sourceId);

  const { content, problems } = convert(html, {
    image: (url) => media.copied(url)?.imageId ?? null,
    link: context.link,
  });
  for (const [problem, times] of problems) {
    report.list(kind, sourceId, times > 1 ? `${problem} (${times} times)` : problem);
  }
  return { content, lacksAltText };
}

/**
 * Creates or updates a content found by its natural key, then publishes it at `publishedAt`.
 * Null leaves it, or takes it back, as a draft.
 */
export async function save(
  site: SiteApi,
  path: string,
  existing: Stored | undefined,
  body: object,
  publishedAt: string | null,
): Promise<Written> {
  // A published content cannot take an image without alternative text: back to draft first.
  if (existing?.state === 'PUBLISHED' && publishedAt === null) {
    await site.post(`${path}/${existing.id}/unpublish`, undefined);
  }
  const { id } = existing
    ? await site.patch<{ id: string }>(`${path}/${existing.id}`, body)
    : await site.post<{ id: string }>(path, body);
  if (publishedAt !== null) await site.post(`${path}/${id}/publish`, { publishedAt });
  return { outcome: existing ? 'updated' : 'created', siteId: id };
}

export const bySlug = <Item extends { slug: string }>(items: Item[]) => new Map(items.map((item) => [item.slug, item]));

/** « 2024-05-03 10:00:00 » or « 2024-05-03T10:00:00 », both in UTC, as an instant. */
export const utc = (date: string) => new Date(`${date.replace(' ', 'T')}Z`).toISOString();
