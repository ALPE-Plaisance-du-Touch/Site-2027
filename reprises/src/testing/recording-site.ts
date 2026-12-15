import { drySite } from '../wordpress/dry-site.ts';
import type { SiteApi } from '../wordpress/site-api.ts';

export interface RecordingSite extends SiteApi {
  /** Every write, in order, with what it sent. */
  writes: { call: string; body: unknown }[];
  /** The rows of a list, whatever their state. */
  rows: (path: string) => Promise<Record<string, unknown>[]>;
}

/** The site of a dry run, keeping what it was asked to write. */
export function recordingSite(): RecordingSite {
  const site = drySite();
  const writes: RecordingSite['writes'] = [];
  return {
    ...site,
    writes,
    rows: (path) => site.listAll(path),
    post: (path, body) => {
      writes.push({ call: `POST ${path}`, body });
      return site.post(path, body);
    },
    patch: (path, body) => {
      writes.push({ call: `PATCH ${path}`, body });
      return site.patch(path, body);
    },
  };
}
