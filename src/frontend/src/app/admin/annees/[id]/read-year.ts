import { cache } from 'react';
import type { SchoolYear } from '@/lib/api-types';
import { readAsAccount, requireAccess } from '@/lib/session';

/** The school year of the address, for the pages of this folder and their titles. */
export const readYear = cache(async (segment: string): Promise<SchoolYear> => {
  await requireAccess('BUREAU');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<SchoolYear>(`/api/school-years/${segment}`);
});
