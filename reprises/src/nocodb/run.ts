// The association's data of NocoDB into the site. Usage, from reprises/:
//   pnpm nocodb --dry-run               reads NocoDB, calls no site, writes nothing
//   pnpm nocodb                         writes to the site of reprises/.env, after the WordPress run
//   pnpm nocodb --env-file=other.env    the same, with other settings
//   pnpm nocodb --site-env-file=site.env    the site of site.env, NocoDB still read with reprises/.env
// A run stopped halfway resumes; a run with nothing left to do changes nothing.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ENV_FILE, loadSettings, NOCODB_SETTINGS, repositoryVersion, SITE_SETTINGS } from '../config.ts';
import { Journal } from '../journal.ts';
import { Report } from '../report.ts';
import { Site } from '../site.ts';
import { importChannels } from './channels.ts';
import type { Context } from './context.ts';
import { drySite } from './dry-site.ts';
import { importDuplicates } from './duplicates.ts';
import { importCandidates, importLists } from './elections.ts';
import { checkMemberships, importChildren, importMemberships, importPeople } from './families.ts';
import { importMandates } from './mandates.ts';
import { importMeetings } from './meetings.ts';
import { readNocoDb } from './read.ts';
import { importSchools, importYears } from './years.ts';

/** Everything, in the order each part needs the one before. */
export async function importNocoDb(context: Context): Promise<void> {
  const { site, journal } = context;
  const schools = new Set((await site.listAll<{ id: string }>('/api/schools')).map(({ id }) => id));
  if (schools.size === 0) throw new Error('the site has no school: run the WordPress migration first');
  // With the journal of a database since dropped, everything would be skipped: better stop.
  if (journal.siteIds('schools').some((id) => !schools.has(id))) {
    throw new Error('the journal in reprises/state/ is of another database: remove it first');
  }

  await importYears(context);
  await importSchools(context);
  await importPeople(context);
  await importChildren(context);
  await importMemberships(context);
  await importMandates(context);
  await importLists(context);
  await importCandidates(context);
  await importMeetings(context);
  await importDuplicates(context);
  await importChannels(context);
  await checkMemberships(context);
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({
      options: {
        'dry-run': { type: 'boolean', default: false },
        'env-file': { type: 'string' },
        'site-env-file': { type: 'string' },
      },
    });
    const file = values['env-file'] ? pathToFileURL(resolve(values['env-file'])) : ENV_FILE;
    // A rehearsal writes to a local site with a token of its own, and reads the same NocoDB.
    const siteFile = values['site-env-file'] ? pathToFileURL(resolve(values['site-env-file'])) : file;
    const nocoDb = loadSettings(NOCODB_SETTINGS, file);
    let target: Pick<Context, 'site' | 'journal'>;
    if (values['dry-run']) {
      target = { site: drySite(), journal: new Journal(null) };
    } else {
      const settings = loadSettings(SITE_SETTINGS, siteFile);
      const site = new Site({ url: settings.SITE_URL, token: settings.SITE_TOKEN });
      await site.checkTarget(repositoryVersion());
      target = { site, journal: Journal.of('nocodb', settings.SITE_URL) };
    }
    const source = await readNocoDb({ url: nocoDb.NOCODB_URL, token: nocoDb.NOCODB_TOKEN, base: nocoDb.NOCODB_BASE });
    const report = new Report();
    try {
      await importNocoDb({ source, report, now: new Date(), ...target });
    } finally {
      console.log(report.render());
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'the run failed');
    process.exitCode = 1;
  }
}
