import { cache } from 'react';
import type { Account } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';

/** The account of the address, for the pages of this folder and their titles. */
export const readAccount = cache(async (segment: string): Promise<Account> => {
  await requireRole('ADMIN');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<Account>(`/api/accounts/${segment}`);
});
