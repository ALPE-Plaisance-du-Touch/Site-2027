import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Report } from './report.ts';
import { safe } from './report.ts';
import { SiteRefusal } from './site.ts';

/** Git-ignored: source and site identifiers only, kept between runs. */
export const STATE_DIR = new URL('../state/', import.meta.url);

type Entries = Record<string, Record<string, string>>;

/**
 * Source id to site id, per kind, written to disk after each row: a run stopped halfway
 * resumes where it stopped, and a run that has nothing left to do writes nothing.
 */
export class Journal {
  readonly #file: string;
  readonly #entries: Entries;

  constructor(file: URL | string) {
    this.#file = file instanceof URL ? fileURLToPath(file) : file;
    this.#entries = read(this.#file);
  }

  /** The journal of one source (`wordpress`, `nocodb`) in `reprises/state/`. */
  static of(source: string): Journal {
    return new Journal(new URL(`${safe(source)}.json`, STATE_DIR));
  }

  get(kind: string, sourceId: string | number): string | undefined {
    return this.#entries[kind]?.[String(sourceId)];
  }

  set(kind: string, sourceId: string | number, siteId: string): void {
    (this.#entries[safe(kind)] ??= {})[safe(sourceId)] = safe(siteId);
    mkdirSync(dirname(this.#file), { recursive: true });
    // Written beside it then renamed: a run killed while writing leaves the previous journal.
    const temporary = `${this.#file}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(this.#entries, null, 2)}\n`);
    renameSync(temporary, this.#file);
  }

  size(kind: string): number {
    return Object.keys(this.#entries[kind] ?? {}).length;
  }
}

function read(file: string): Entries {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') return {};
    throw error;
  }
  return JSON.parse(text) as Entries;
}

export interface Written {
  outcome: 'created' | 'updated' | 'skipped';
  siteId: string;
}

export interface ImportOptions<Row> {
  kind: string;
  rows: Iterable<Row> | AsyncIterable<Row>;
  sourceId: (row: Row) => string | number;
  journal: Journal;
  report: Report;
  /** Creates or updates the row on the site, by its natural key, and says which. */
  write: (row: Row) => Promise<Written>;
}

/**
 * Writes rows one after the other, in order. A row already in the journal is skipped without
 * a call; a row the site refuses is reported with its code and the run goes on; anything else
 * (site gone, wrong site, a bug) stops the run, the journal keeping what was written.
 */
export async function importRows<Row>(options: ImportOptions<Row>): Promise<void> {
  const { kind, journal, report } = options;
  for await (const row of options.rows) {
    const sourceId = options.sourceId(row);
    report.count(kind, 'read');
    if (journal.get(kind, sourceId) !== undefined) {
      report.count(kind, 'skipped');
      continue;
    }
    try {
      const { outcome, siteId } = await options.write(row);
      journal.set(kind, sourceId, siteId);
      report.count(kind, outcome);
    } catch (error) {
      if (!(error instanceof SiteRefusal)) throw error;
      report.refused(kind, sourceId, `${error.status} ${error.code}`);
    }
  }
}
