import type { Prisma } from '../generated/prisma/client.js';
import { currentFirstYear } from './school-years.js';

/** A mandate that has not been ended, whatever its year. */
export const NOT_ENDED = { endedAt: null } as const;

/** The mandates that give the rights of the bureau: in force now, for the year in progress. */
export function bureauInForce(now = new Date()): Prisma.MandateWhereInput {
  return { body: 'BUREAU', ...NOT_ENDED, schoolYear: { firstYear: currentFirstYear(now) } };
}
