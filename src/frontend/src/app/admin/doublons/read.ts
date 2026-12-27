import type { DuplicateGroup } from '@/lib/api-types';
import { DUPLICATE_CRITERIA, DUPLICATE_STRENGTHS, labelOf } from '@/lib/labels';

export const PATH = '/admin/doublons';

/** The bureau, and the treasury of the year: as the API decides it. */
export const MANAGERS = ['BUREAU', 'TREASURY'] as const;

/** « Forte · adresse e-mail · familles différentes · 2 fiches ». */
export function describeGroup({ strength, criteria, isAcrossFamilies, guardianIds }: DuplicateGroup): string {
  return [
    labelOf(DUPLICATE_STRENGTHS, strength),
    criteria.map((criterion) => labelOf(DUPLICATE_CRITERIA, criterion)).join(', '),
    isAcrossFamilies ? 'familles différentes' : 'même famille',
    `${guardianIds.length} fiches`,
  ].join(' · ');
}

/** The final record, when this one is kept. */
export const finalRecordPath = (id: string, keepId: string) =>
  `${PATH}/${encodeURIComponent(id)}/fusion?garder=${encodeURIComponent(keepId)}`;
