import { cache } from 'react';
import type { BadgeTone } from '@/components/ui/Badge';
import type { HelloAssoNotificationDetail, NotificationResult } from '@/lib/api-types';
import { readAsAccount, requireAccess } from '@/lib/session';

export const PATH = '/admin/helloasso';

/** The bureau, and the treasury of the year: as the API decides it. */
export const MANAGERS = ['BUREAU', 'TREASURY'] as const;

/** The tabs of the archive: the address's words, and the API's filters. */
export const VIEWS = new Map<string, { result: NotificationResult | ''; label: string }>([
  ['toutes', { result: '', label: 'Toutes' }],
  ['en-erreur', { result: 'ERROR', label: 'En erreur' }],
  ['ignorees', { result: 'IGNORED', label: 'Ignorées' }],
]);

export const RESULT_TONES: Record<NotificationResult, BadgeTone> = {
  RECEIVED: 'info',
  PROCESSED: 'success',
  IGNORED: 'neutral',
  ERROR: 'danger',
};

export const readNotification = cache(async (segment: string): Promise<HelloAssoNotificationDetail> => {
  await requireAccess(MANAGERS);
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<HelloAssoNotificationDetail>(`/api/helloasso/notifications/${segment}`);
});
