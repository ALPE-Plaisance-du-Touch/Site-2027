import { importRows, type Written } from '../journal.ts';
import { plainText, type WpPage } from './read.ts';
import { formerPath } from './redirects.ts';
import { bySlug, importBody, NO_ALT_TEXT, save, type Context, type Stored } from './site-api.ts';
import { ACTIONS, PAGES } from './tables.ts';

/** Shorter than this, a page only says it is still to be written. */
const MIN_TEXT = 20;
const NO_TEXT = 'no text on the WordPress: to be written';

const pagesByPath = (pages: WpPage[]) => new Map(pages.map((page) => [formerPath(page.link), page]));
const isWritten = (page: WpPage | undefined): page is WpPage =>
  page !== undefined && plainText(page.content.rendered).length >= MIN_TEXT;

/** The five actions: made and published when missing, their body from the WordPress when it has one. */
export async function importActions(context: Context): Promise<void> {
  const { source, site, journal, report } = context;
  const kind = 'actions';
  const existing = bySlug((await site.get<{ items: Stored[] }>('/api/actions')).items);
  const pages = pagesByPath(source.pages);
  await importRows({
    kind,
    rows: ACTIONS,
    sourceId: ({ slug }) => slug,
    journal,
    report,
    write: async ({ path, slug, name, summary }): Promise<Written> => {
      const known = existing.get(slug);
      const page = pages.get(formerPath(path));
      const now = new Date().toISOString();
      if (!isWritten(page)) {
        report.list(kind, slug, NO_TEXT);
        // Its card, its news and its events are worth a page without a text of its own.
        return known ? { outcome: 'skipped', siteId: known.id } : save(site, '/api/actions', undefined, { name, slug, summary }, now);
      }
      const { content, lacksAltText } = await importBody(context, kind, page.id, page.content.rendered);
      if (lacksAltText) report.list(kind, slug, NO_ALT_TEXT);
      const body = known ? { body: content } : { name, slug, summary, body: content };
      return save(site, '/api/actions', known, body, lacksAltText ? null : now);
    },
  });
}

/** The background pages; every other page of the WordPress is a redirect only. */
export async function importPages(context: Context): Promise<void> {
  const { source, site, journal, report } = context;
  const kind = 'pages';
  const list = async () => {
    const { items } = await site.get<{ items: (Stored & { path: string })[] }>('/api/pages');
    return new Map(items.map((page) => [page.path, page]));
  };
  let existing = await list();
  const pages = pagesByPath(source.pages);

  const tabled = new Set(['/', ...PAGES.flatMap(({ paths }) => paths), ...ACTIONS.map(({ path }) => path)].map(formerPath));
  for (const page of source.pages) {
    if (!tabled.has(formerPath(page.link))) report.list(kind, page.id, 'not in the table of pages: left out');
  }

  await importRows({
    kind,
    rows: PAGES.flatMap(({ paths, target, page }) => (page ? [{ former: paths[0]!, target, ...page }] : [])),
    sourceId: ({ slug }) => slug,
    journal,
    report,
    write: async ({ former, target, slug, title, parentSlug, publish }): Promise<Written> => {
      const page = pages.get(formerPath(former));
      const known = existing.get(target);
      if (!publish) report.list(kind, slug, 'draft: to be published or not');
      if (!isWritten(page)) {
        report.list(kind, slug, NO_TEXT);
        if (known) return { outcome: 'skipped', siteId: known.id };
      }
      const parentId = parentSlug ? existing.get(`/${parentSlug}`)?.id : undefined;
      const body: Record<string, unknown> = known ? {} : { title, slug, ...(parentId && { parentId }) };
      let isPublishable = publish && isWritten(page);
      if (isWritten(page)) {
        const { content, lacksAltText } = await importBody(context, kind, page.id, page.content.rendered);
        body.body = content;
        if (lacksAltText) {
          report.list(kind, slug, NO_ALT_TEXT);
          isPublishable = false;
        }
      }
      const written = await save(site, '/api/pages', known, body, isPublishable ? new Date().toISOString() : null);
      // The next page may be its child.
      existing = await list();
      return written;
    },
  });
}
