// The content of the WordPress into the site. Usage, from reprises/:
//   pnpm wordpress --dry-run               reads the WordPress, calls no site, writes nothing
//   pnpm wordpress                         writes to the site of reprises/.env
//   pnpm wordpress --env-file=other.env    the same, with other settings
// A run stopped halfway resumes; a run with nothing left to do changes nothing.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ENV_FILE, loadSettings, repositoryVersion, SITE_SETTINGS } from '../config.ts';
import { Journal } from '../journal.ts';
import { Report } from '../report.ts';
import { Site } from '../site.ts';
import { drySite } from './dry-site.ts';
import { importEvents, importPlaces } from './events.ts';
import { MediaCopier } from './media.ts';
import { importNews } from './news.ts';
import { importActions, importPages } from './pages.ts';
import { downloadWith, readWordPress, type Download, type WordPress } from './read.ts';
import { addressBook, linkResolver, redirectRows, writeRedirects } from './redirects.ts';
import { importSchools } from './schools.ts';
import type { SiteApi, Stored } from './site-api.ts';

/** The contents a visitor can open, named as `addressBook` needs them. */
async function publishedOn(site: SiteApi): Promise<Set<string>> {
  const { items: pages } = await site.get<{ items: (Stored & { path: string })[] }>('/api/pages');
  const { items: actions } = await site.get<{ items: Stored[] }>('/api/actions');
  const news = await site.listAll<Stored>('/api/news');
  const past = await site.listAll<Stored>('/api/events', { when: 'past' });
  const upcoming = await site.listAll<Stored>('/api/events', { when: 'upcoming' });
  const schools = await site.listAll<{ slug: string }>('/api/schools');
  const live = <Item extends Stored>(kind: string, items: Item[], keyOf: (item: Item) => string = ({ slug }) => slug) =>
    items.filter(({ state }) => state === 'PUBLISHED').map((item) => `${kind}:${keyOf(item)}`);
  return new Set([
    ...live('page', pages, ({ path }) => path),
    ...live('action', actions),
    ...live('news', news),
    ...live('event', [...past, ...upcoming]),
    ...schools.map(({ slug }) => `school:${slug}`),
  ]);
}

export interface ImportOptions {
  source: WordPress;
  site: SiteApi;
  journal: Journal;
  report: Report;
  download: Download;
}

export async function importWordPress(options: ImportOptions): Promise<void> {
  const { source, site, journal, report } = options;
  // With the journal of a database since dropped, everything would be skipped: better stop.
  const schools = new Set((await site.listAll<{ id: string }>('/api/schools')).map(({ id }) => id));
  if (journal.siteIds('schools').some((id) => !schools.has(id))) {
    throw new Error('the journal in reprises/state/ is of another database: remove it first');
  }

  const media = new MediaCopier(options);
  const { book, unknown } = addressBook(source);
  const context = { source, site, journal, report, media, link: linkResolver(book, media) };
  await importSchools(context);
  await importPlaces(context);
  await importActions(context);
  await importPages(context);
  await importNews(context);
  await importEvents(context);

  media.recall();
  await writeRedirects(redirectRows(book, media.addresses(), await publishedOn(site)), site, report);
  for (const path of unknown) report.list('redirects', path, 'in a sitemap, without a destination');
  report.list('files', `${media.leftBehind()} files`, 'not copied: used by no content, or refused');
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({
      options: { 'dry-run': { type: 'boolean', default: false }, 'env-file': { type: 'string' } },
    });
    const report = new Report();
    let target: Pick<ImportOptions, 'site' | 'journal' | 'download'>;
    if (values['dry-run']) {
      target = { site: drySite(), journal: new Journal(null), download: async () => new Uint8Array() };
    } else {
      const file = values['env-file'] ? pathToFileURL(resolve(values['env-file'])) : ENV_FILE;
      const settings = loadSettings(SITE_SETTINGS, file);
      const site = new Site({ url: settings.SITE_URL, token: settings.SITE_TOKEN });
      await site.checkTarget(repositoryVersion());
      target = { site, journal: Journal.of('wordpress', settings.SITE_URL), download: downloadWith() };
    }
    const source = await readWordPress();
    try {
      await importWordPress({ source, report, ...target });
    } finally {
      console.log(report.render());
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'the run failed');
    process.exitCode = 1;
  }
}
