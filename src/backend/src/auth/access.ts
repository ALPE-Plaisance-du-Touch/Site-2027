import type { FastifyInstance } from 'fastify';
import type { Role } from '../generated/prisma/client.js';
import { findSignedInAccount, type SignedInAccount } from './session.js';

/** Who may call a route: anyone, or the accounts of at least this role. */
export type Access = 'public' | Role;

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
  }
  interface FastifyRequest {
    /** The caller, on every route that is not public. */
    account: SignedInAccount | null;
  }
}

// Each role includes the previous one.
const ROLE_RANK: Record<Role, number> = { READER: 1, EDITOR: 2, ADMIN: 3 };

/**
 * The single place that decides what an account may do. Rights derived from mandates and
 * memberships will be added here, next to the stored role.
 */
export function canAccess(account: SignedInAccount, access: Access): boolean {
  return access === 'public' || ROLE_RANK[account.role] >= ROLE_RANK[access];
}

/**
 * Denies by default: a route that does not declare `config.access` stops the application from
 * starting. Call it before registering any route.
 */
export function enforceAccess(app: FastifyInstance): void {
  app.decorateRequest('account', null);

  app.addHook('onRoute', (route) => {
    if (!route.config?.access) {
      throw new Error(`Route ${String(route.method)} ${route.url} declares no access rule`);
    }
  });

  // Before the body is even read: an unknown caller learns nothing from validation errors.
  app.addHook('onRequest', async (request, reply) => {
    if (request.is404) return;
    const { access } = request.routeOptions.config;
    if (access === 'public') return;

    reply.header('cache-control', 'no-store');
    const account = await findSignedInAccount(app, request);
    if (!account) {
      return reply.code(401).send({ error: 'unauthenticated', message: 'Sign-in required' });
    }
    if (!access || !canAccess(account, access)) {
      return reply.code(403).send({ error: 'forbidden', message: 'Not allowed for this account' });
    }
    request.account = account;
  });
}

/** The caller of a route that is not public. */
export function callerOf(request: { account: SignedInAccount | null }): SignedInAccount {
  if (!request.account) throw new Error('callerOf() used on a public route');
  return request.account;
}
