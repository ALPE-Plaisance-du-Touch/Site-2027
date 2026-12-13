import { cache } from 'react';
import type { BadgeTone } from '@/components/ui/Badge';
import type { Membership, MembershipStatus, MembershipSummary } from '@/lib/api-types';
import { textParam, type SearchParams } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';

export const PATH = '/admin/adhesions';

/** The bureau, and the treasury of the year: as the API decides it. */
export const MANAGERS = ['BUREAU', 'TREASURY'] as const;

/** The tabs of the list: the address's words, and the API's filters. */
export const FILTERS = new Map([
  ['toutes', { filter: 'all', label: 'Toutes' }],
  ['validees', { filter: 'validated', label: 'Validées' }],
  ['en-attente', { filter: 'pending', label: 'En attente' }],
  ['a-recevoir', { filter: 'to-receive', label: 'Règlements à recevoir' }],
  ['doubles', { filter: 'doubles', label: 'Doubles adhésions' }],
  ['autres-etablissements', { filter: 'other-schools', label: 'Établissements à traiter' }],
]);

/** The year of the address, as 2026 for 2026-2027; empty for the year families join today. */
export function yearParam(params: SearchParams): number | '' {
  const year = Number(textParam(params, 'annee'));
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : '';
}

export const readSummary = cache((year: number | '') =>
  readAsAccount<MembershipSummary>(`/api/memberships/summary${year === '' ? '' : `?year=${year}`}`),
);

/** The membership of the address, for the pages of its folder and their titles. */
export const readMembership = cache(async (segment: string): Promise<Membership> => {
  await requireAccess(MANAGERS);
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<Membership>(`/api/memberships/${segment}`);
});

export const recordOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`;

export const STATUS_TONES: Record<MembershipStatus, BadgeTone> = {
  VALIDATED: 'success',
  PENDING: 'warning',
  REFUNDED: 'neutral',
  CANCELLED: 'neutral',
};

/** Paid by hand and not received yet: the treasury marks it. */
export const isToReceive = ({ status, paymentMeans, paymentReceivedAt }: Pick<Membership, 'status' | 'paymentMeans' | 'paymentReceivedAt'>) =>
  status === 'PENDING' && paymentMeans !== 'CARD' && paymentReceivedAt === null;
