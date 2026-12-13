import type { Database } from '../db.js';
import type { ChannelPopulation, GapReason, Prisma } from '../generated/prisma/client.js';
import { standingOf } from '../management/memberships.js';
import { storedPhone } from '../management/normalize.js';
import { NOT_ENDED } from '../reference/in-force.js';
import { currentFirstYear } from '../reference/school-years.js';

/**
 * Who belongs to a channel's population this school year: rule 16, as the site knows it.
 * - MEMBERS: a parent of a member family, « to renew » included while it keeps its access;
 * - BOARD: a mandate in force this year, or the head of a list of the year (they have no mandate);
 * - BUREAU: a mandate of the bureau in force;
 * - HEADS_OF_LIST: the head of a list of the year;
 * - EVERYONE: anybody.
 * The site only answers; what to do with the answer stays in the workflows.
 */

const REASONS: Record<Exclude<ChannelPopulation, 'EVERYONE'>, GapReason> = {
  MEMBERS: 'NOT_MEMBER',
  BOARD: 'NO_MANDATE',
  BUREAU: 'NOT_BUREAU',
  HEADS_OF_LIST: 'NOT_HEAD_OF_LIST',
};

const PERSON = (now: Date) =>
  ({
    id: true,
    firstName: true,
    lastName: true,
    phone: true,
    family: { select: { memberships: { select: { status: true, schoolYear: { select: { firstYear: true } } } } } },
    mandates: { where: { ...NOT_ENDED, schoolYear: { firstYear: currentFirstYear(now) } }, select: { body: true } },
    candidacies: {
      where: { role: 'HEAD_OF_LIST', list: { schoolYear: { firstYear: currentFirstYear(now) } } },
      select: { id: true },
    },
  }) as const satisfies Prisma.GuardianSelect;

type Person = Prisma.GuardianGetPayload<{ select: ReturnType<typeof PERSON> }>;

export function belongs(person: Person, population: ChannelPopulation, now = new Date()): boolean {
  const isHeadOfList = person.candidacies.length > 0;
  switch (population) {
    case 'EVERYONE':
      return true;
    case 'MEMBERS':
      return person.family !== null && standingOf(person.family.memberships, now).quality !== 'NON_MEMBER';
    case 'BOARD':
      return person.mandates.length > 0 || isHeadOfList;
    case 'BUREAU':
      return person.mandates.some(({ body }) => body === 'BUREAU');
    default:
      return isHeadOfList;
  }
}

export interface Lookup {
  /** As asked. */
  phone: string;
  isConform: boolean;
  reason: GapReason | null;
  /** Only what the workflow needs to name the person. */
  guardian: { id: string; firstName: string; lastName: string } | null;
}

/**
 * Conform or not, for each phone, with the reason and the person found. When several records share
 * a phone, one that belongs wins.
 */
export async function lookUp(db: Database, population: ChannelPopulation, phones: string[], now = new Date()): Promise<Lookup[]> {
  const stored = phones.map((phone) => storedPhone(phone));
  const people = await db.guardian.findMany({
    where: { phone: { in: stored.filter((phone): phone is string => phone !== null) } },
    orderBy: { createdAt: 'asc' },
    select: PERSON(now),
  });
  return phones.map((phone, index) => {
    const found = people.filter((person) => stored[index] !== null && person.phone === stored[index]);
    const match = found.find((person) => belongs(person, population, now)) ?? found[0];
    const name = match && { id: match.id, firstName: match.firstName, lastName: match.lastName };
    if (!match) return { phone, isConform: population === 'EVERYONE', reason: population === 'EVERYONE' ? null : 'UNKNOWN', guardian: null };
    const isConform = belongs(match, population, now);
    return { phone, isConform, reason: isConform || population === 'EVERYONE' ? null : REASONS[population], guardian: name ?? null };
  });
}
