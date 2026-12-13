import type { MandateFunction, Prisma } from '../generated/prisma/client.js';
import { currentFirstYear } from './school-years.js';

/** A mandate that has not been ended, whatever its year. */
export const NOT_ENDED = { endedAt: null } as const;

/** The functions whose mandate opens memberships and families. */
export const TREASURY_FUNCTIONS: ReadonlySet<MandateFunction> = new Set(['TREASURER', 'DEPUTY_TREASURER']);

/** The mandates that give the treasury's right to memberships and families. */
export function treasuryInForce(now = new Date()): Prisma.MandateWhereInput {
  return {
    function: { in: [...TREASURY_FUNCTIONS] },
    ...NOT_ENDED,
    schoolYear: { firstYear: currentFirstYear(now) },
  };
}

/** The mandates that give the rights of the bureau: in force now, for the year in progress. */
export function bureauInForce(now = new Date()): Prisma.MandateWhereInput {
  return { body: 'BUREAU', ...NOT_ENDED, schoolYear: { firstYear: currentFirstYear(now) } };
}
