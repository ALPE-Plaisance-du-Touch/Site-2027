import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Role } from '../generated/prisma/client.js';

export interface SignedInAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/**
 * The account behind the session cookie, or null. Role and status are read from the database
 * on each request: a change applies at once, whatever the age of the session.
 */
export async function findSignedInAccount(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<SignedInAccount | null> {
  if (!request.headers.cookie) return null;
  const session = await app.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  if (!session) return null;
  return app.db.user.findFirst({
    where: { id: session.user.id, disabledAt: null },
    select: { id: true, name: true, email: true, role: true },
  });
}
