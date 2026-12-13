import { cache } from 'react';
import type { ElectoralList } from '@/lib/api-types';
import { readAsAccount, requireAccess } from '@/lib/session';

export const PATH = '/admin/elections';

/** The bureau opens every list; a head of list, its own: as the API decides it. */
export const MANAGERS = ['BUREAU', 'HEAD_OF_LIST'] as const;

export const readList = cache(async (segment: string): Promise<ElectoralList> => {
  await requireAccess(MANAGERS);
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<ElectoralList>(`/api/elections/${segment}`);
});

export const recordOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`;
