import { cache } from 'react';
import type { RedirectRecord } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';

export const SCREEN = '/admin/redirections';

/** The redirect of the address, for the pages of its folder and their titles. */
export const readRedirect = cache(async (segment: string): Promise<RedirectRecord> => {
  await requireRole('ADMIN');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<RedirectRecord>(`/api/redirects/${segment}`);
});
