import { cache } from 'react';
import type { ContactMessage } from '@/lib/api-types';
import { readAsAccount, requireAccess } from '@/lib/session';

export const PATH = '/admin/messages';

/** As the API decides it: the editors and the members of the bureau. */
export const READERS = ['EDITOR', 'BUREAU', 'HEAD_OF_LIST'] as const;

/** What each tab of the address asks the API. */
export const STATES = new Map([
  ['a-traiter', 'TO_HANDLE'],
  ['traites', 'HANDLED'],
]);

/** The message of the address, for the pages of its folder and their titles. */
export const readMessage = cache(async (segment: string): Promise<ContactMessage> => {
  await requireAccess(READERS);
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<ContactMessage>(`/api/contact-messages/${segment}`);
});
