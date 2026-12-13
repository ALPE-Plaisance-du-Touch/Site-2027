import { cache } from 'react';
import type { Family } from '@/lib/api-types';
import { SCHOOL_TYPES, labelOf } from '@/lib/labels';
import { readPublic } from '@/lib/public-api';
import type { PublicList, SchoolSummary } from '@/lib/public-types';
import { readAsAccount, requireAccess } from '@/lib/session';

export const PATH = '/admin/familles';

/** The bureau, and the treasury of the year: as the API decides it. */
export const MANAGERS = ['BUREAU', 'TREASURY'] as const;

/** The value of the school list that asks for a school typed in full. */
export const OTHER_SCHOOL = 'autre';

/** The family of the address, for the pages of its folder and their titles. */
export const readFamily = cache(async (segment: string): Promise<Family> => {
  await requireAccess(MANAGERS);
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<Family>(`/api/families/${segment}`);
});

/** The active schools, as [id, label], for a child's school. */
export async function schoolChoices(): Promise<[string, string][]> {
  const { items } = await readPublic<PublicList<SchoolSummary>>('/api/public/schools');
  return items.map(({ id, shortName, type }) => [id, `${shortName} (${labelOf(SCHOOL_TYPES, type).toLowerCase()})`]);
}

/** A stored phone as people read it: +33 6 12 34 56 78. */
export function displayPhone(stored: string): string {
  const french = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(stored);
  return french ? `+33 ${french.slice(1).join(' ')}` : stored;
}
