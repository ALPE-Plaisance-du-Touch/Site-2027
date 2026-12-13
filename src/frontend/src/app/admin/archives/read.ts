import type { ArchiveCounts } from '@/lib/api-types';
import { FAMILY_PATHS, PAYMENT_MEANS, SCHOOL_LEVELS, SCHOOL_TYPES } from '@/lib/labels';

export const PATH = '/admin/archives';

/** How each breakdown reads, and the labels of its codes. */
export const BREAKDOWNS: { name: Exclude<keyof ArchiveCounts, 'memberFamilies' | 'feesCents' | 'donationsCents'>; title: string; codes?: Map<string, string> }[] = [
  { name: 'byPath', title: 'Familles par parcours', codes: FAMILY_PATHS },
  { name: 'bySchool', title: 'Familles par établissement' },
  { name: 'bySchoolType', title: 'Familles par type d’établissement', codes: SCHOOL_TYPES },
  { name: 'byLevel', title: 'Familles par niveau', codes: SCHOOL_LEVELS },
  { name: 'childrenBySchool', title: 'Enfants par établissement' },
  { name: 'childrenByLevel', title: 'Enfants par niveau', codes: SCHOOL_LEVELS },
  { name: 'membershipsByMeans', title: 'Adhésions par mode de règlement', codes: PAYMENT_MEANS },
];

const SPECIAL = new Map([
  ['OTHERS', 'Autres (moins de 5 chacun)'],
  ['TYPED_SCHOOL', 'Établissement saisi à la main'],
  ['UNKNOWN', 'Niveau non précisé'],
]);

export function labelOfKey(key: string, codes?: Map<string, string>): string {
  return SPECIAL.get(key) ?? codes?.get(key) ?? key;
}

/** A label typed back to its code, when it is one. */
export function keyOfLabel(label: string, codes?: Map<string, string>): string {
  const wanted = label.trim().toLowerCase();
  for (const [key, text] of [...SPECIAL, ...(codes ?? [])]) {
    if (text.toLowerCase() === wanted || key.toLowerCase() === wanted) return key;
  }
  if (wanted === 'autres') return 'OTHERS';
  return label.trim();
}
