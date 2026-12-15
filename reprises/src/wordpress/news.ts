import { importRows } from '../journal.ts';
import { plainText, type WpPost } from './read.ts';
import { bySlug, importBody, NO_ALT_TEXT, save, utc, type Context, type Stored } from './site-api.ts';
import { ACTIONS, SCHOOLS } from './tables.ts';

const KIND = 'news';
const MAX_TITLE = 200;
const MAX_LEAD = 500;
const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });
const CUT = /\s*(?:\[…\]|\[\.\.\.\])$/;

/** A summary someone wrote: WordPress makes the others from the first words of the text. */
export function leadOf(post: Pick<WpPost, 'excerpt' | 'content'>): string | null {
  const excerpt = plainText(post.excerpt.rendered);
  if (!excerpt || excerpt.length > MAX_LEAD || CUT.test(excerpt)) return null;
  const letters = (text: string) => text.replace(/\s+/g, '');
  return letters(plainText(post.content.rendered)).startsWith(letters(excerpt)) ? null : excerpt;
}

/** Every post, at its own address and date. One that shows an image without text stays a draft. */
export async function importNews(context: Context): Promise<void> {
  const { source, site, journal, report, media } = context;
  const existing = bySlug(await site.listAll<Stored>('/api/news'));
  const actions = bySlug((await site.get<{ items: Stored[] }>('/api/actions')).items);
  const schools = bySlug(await site.listAll<{ id: string; slug: string }>('/api/schools'));
  const categories = new Map(source.categories.map(({ id, slug }) => [id, slug]));

  await importRows<WpPost>({
    kind: KIND,
    rows: source.posts.toSorted((left, right) => left.date_gmt.localeCompare(right.date_gmt)),
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (post) => {
      const slugs = new Set(post.categories.map((id) => categories.get(id)));
      const idsOf = (rows: readonly { slug: string; categories: string[] }[], known: Map<string, { id: string }>) =>
        rows.filter((row) => row.categories.some((slug) => slugs.has(slug))).flatMap(({ slug }) => known.get(slug)?.id ?? []);

      const { content, lacksAltText } = await importBody(context, KIND, post.id, post.content.rendered);
      const cover = post.featured_media > 0 ? await media.copy(post.featured_media, KIND, post.id) : null;
      const coverImageId = cover?.imageId ?? null;
      const isMissingText = lacksAltText || (coverImageId !== null && !media.hasAltText(post.featured_media));
      if (isMissingText) report.list(KIND, post.id, NO_ALT_TEXT);
      const title = plainText(post.title.rendered).slice(0, MAX_TITLE);
      if (!title) report.list(KIND, post.id, 'draft: no title, named after its date');
      const isDraft = isMissingText || !title;

      const body = {
        title: title || `Actualité du ${DAY.format(new Date(utc(post.date_gmt)))}`,
        slug: post.slug,
        lead: leadOf(post),
        body: content,
        coverImageId,
        actionIds: idsOf(ACTIONS, actions),
        schoolIds: idsOf(SCHOOLS, schools),
      };
      return save(site, '/api/news', existing.get(post.slug), body, isDraft ? null : utc(post.date_gmt));
    },
  });
}
