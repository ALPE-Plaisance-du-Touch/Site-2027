import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Transaction } from '../audit/audit.js';
import type { Prisma, Role } from '../generated/prisma/client.js';
import { TREASURY_FUNCTIONS, bureauInForce, treasuryInForce } from '../reference/in-force.js';
import { currentFirstYear } from '../reference/school-years.js';

export interface SignedInAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** The person this account belongs to, if an administrator linked one. */
  guardianId: string | null;
  /** Through a mandate in force, whatever the role. */
  isBureauMember: boolean;
  /** Treasurer or deputy treasurer this year: memberships and families. */
  isTreasurer: boolean;
  /** The schools whose ALPE list this person heads this year: its list and its messages. */
  headOfListSchoolIds: string[];
  /** The family of this person: « Ma famille ». */
  familyId: string | null;
}

/** What to read of an account to know its rights. A function: it depends on today. */
export function rightsSelect() {
  return {
    id: true,
    name: true,
    email: true,
    role: true,
    guardianId: true,
    guardian: {
      select: {
        familyId: true,
        // The mandates in force that give a right: of the bureau, or of the treasury.
        mandates: {
          where: { OR: [bureauInForce(), treasuryInForce()] },
          select: { body: true, function: true },
        },
        candidacies: {
          where: { role: 'HEAD_OF_LIST', list: { schoolYear: { firstYear: currentFirstYear() } } },
          select: { list: { select: { schoolId: true } } },
        },
      },
    },
  } satisfies Prisma.UserSelect;
}

export function withRights({
  guardian,
  ...account
}: Prisma.UserGetPayload<{ select: ReturnType<typeof rightsSelect> }>): SignedInAccount {
  const mandates = guardian?.mandates ?? [];
  return {
    ...account,
    isBureauMember: mandates.some(({ body }) => body === 'BUREAU'),
    isTreasurer: mandates.some((mandate) => TREASURY_FUNCTIONS.has(mandate.function)),
    headOfListSchoolIds: [...new Set((guardian?.candidacies ?? []).map(({ list }) => list.schoolId))],
    familyId: guardian?.familyId ?? null,
  };
}

/** An active account and its rights at this moment, or null. */
export async function findActiveAccount(
  db: Transaction,
  id: string,
): Promise<SignedInAccount | null> {
  const account = await db.user.findFirst({
    where: { id, disabledAt: null },
    select: rightsSelect(),
  });
  return account && withRights(account);
}

/**
 * The account behind the session cookie, or null. Rights and status are read from the database
 * on each request: a change applies at once, whatever the age of the session.
 */
export async function findSignedInAccount(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<SignedInAccount | null> {
  if (!request.headers.cookie) return null;
  const session = await app.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  if (!session) return null;
  return findActiveAccount(app.db, session.user.id);
}
