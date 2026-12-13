import type { MembershipStatus } from '../generated/prisma/client.js';
import { currentFirstYear, membershipFirstYear, parisMonth } from '../reference/school-years.js';

/** What a family is to the association today, from its memberships and the date in Paris. */
export type MemberQuality = 'MEMBER' | 'TO_RENEW' | 'NON_MEMBER';

/** How a family came to a school year, or did not. */
export type FamilyPath = 'NEW' | 'REJOINED' | 'RETURNING' | 'NOT_REJOINED' | 'FORMER';

/**
 * The memberships that make a member. A cheque waiting to be received does not yet: handing it over
 * validates the membership.
 */
export const COUNTED: readonly MembershipStatus[] = ['VALIDATED'];

/** The memberships that make a double when a family has two for one year. */
export const NOT_UNDONE: readonly MembershipStatus[] = ['PENDING', 'VALIDATED'];

const SEPTEMBER = 9;

/**
 * - a membership of the year in progress makes a member;
 * - from 1 July, so does a membership of the next year, all summer long;
 * - in September, a member of the year just ended is « to renew », and keeps its access;
 * - from 1 October, it is not a member any more.
 *
 * `years` are the first calendar years of the family's counted memberships.
 */
export function memberQuality(years: Iterable<number>, now = new Date()): MemberQuality {
  const joined = new Set(years);
  const current = currentFirstYear(now);
  if (joined.has(current) || joined.has(membershipFirstYear(now))) return 'MEMBER';
  const { month } = parisMonth(now);
  return month === SEPTEMBER && joined.has(current - 1) ? 'TO_RENEW' : 'NON_MEMBER';
}

/**
 * The family's path for the year starting in `firstYear`: new, rejoined or returning after a gap
 * when it joined; not rejoined or former when it did not. Null for a family that never joined.
 */
export function familyPath(years: Iterable<number>, firstYear: number): FamilyPath | null {
  const joined = new Set(years);
  const before = [...joined].filter((year) => year < firstYear);
  const lastYear = joined.has(firstYear - 1);
  if (joined.has(firstYear)) {
    if (lastYear) return 'REJOINED';
    return before.length === 0 ? 'NEW' : 'RETURNING';
  }
  if (lastYear) return 'NOT_REJOINED';
  return before.length > 0 ? 'FORMER' : null;
}

/**
 * Whether the families of last year that have not rejoined are still « to renew » for the year
 * starting in `firstYear`: until 30 September of that year, in Paris. Afterwards they did not rejoin.
 */
export function isRenewalOpen(firstYear: number, now = new Date()): boolean {
  const current = currentFirstYear(now);
  if (current < firstYear) return true;
  return current === firstYear && parisMonth(now).month === SEPTEMBER;
}
