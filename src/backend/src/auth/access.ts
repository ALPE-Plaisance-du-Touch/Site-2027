import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuditAuthor, Transaction } from '../audit/audit.js';
import { ApiError } from '../errors.js';
import type { Role } from '../generated/prisma/client.js';
import { bearerOf, findTokenCaller, type TokenCaller } from './api-token.js';
import { IMPORT_SCOPE, type Scope } from './scopes.js';
import { findActiveAccount, findSignedInAccount, type SignedInAccount } from './session.js';

/**
 * A kind of caller: the accounts of at least this role, the members of the current bureau, its
 * treasurers, the heads of an ALPE list this year, for their own school only, or the parents of a
 * family, for their own family only.
 */
export type Grant = Role | 'BUREAU' | 'TREASURY' | 'HEAD_OF_LIST' | 'FAMILY';

/**
 * Who may call a route: anyone, the callers of any of these kinds, or, for the MCP endpoint alone,
 * any valid API token and no session.
 */
export type Access = 'public' | 'token' | Grant | readonly Grant[];

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
    /** Opens the route to the API tokens that hold this scope, within their owner's role. */
    scope?: Scope;
    /**
     * Called by another service, server to server, which proves itself by a secret in the
     * address: no browser sends it, so the origin of the site is not required.
     */
    isWebhook?: boolean;
    /** Sends a file: a page shows many, so they have a limit of their own. */
    isFile?: boolean;
  }
  interface FastifyRequest {
    /** The caller, on every route that is not public. The owner when a token is used. */
    account: SignedInAccount | null;
    /** The API token used, if any. */
    apiToken: TokenCaller['token'] | null;
  }
}

// Each role includes the previous one.
const ROLE_RANK: Record<Role, number> = { READER: 1, EDITOR: 2, ADMIN: 3 };

export const INSUFFICIENT_SCOPE = {
  error: 'insufficient_scope',
  message: 'This API token does not open this route',
} as const;

function holds(account: SignedInAccount, grant: Grant): boolean {
  if (grant === 'BUREAU') return account.isBureauMember || account.role === 'ADMIN';
  if (grant === 'TREASURY') return account.isTreasurer || account.role === 'ADMIN';
  if (grant === 'HEAD_OF_LIST') return account.headOfListSchoolIds.length > 0 || account.role === 'ADMIN';
  // Their own family, and no other: never opened by the administrator role alone.
  if (grant === 'FAMILY') return account.familyId !== null;
  return ROLE_RANK[account.role] >= ROLE_RANK[grant];
}

/**
 * The single place that decides what an account may do, from its stored role and from the rights
 * derived from its mandates.
 */
export function canAccess(account: SignedInAccount, access: Access): boolean {
  if (access === 'token') return false;
  if (access === 'public') return true;
  return [access].flat().some((grant) => holds(account, grant));
}

/**
 * Checks the author of a write again, inside its transaction and under its lock: they may have
 * lost their right since the request was accepted. Returns whether they are an administrator, and
 * the account acting: a token's owner.
 */
export async function requireStillAllowed(
  tx: Transaction,
  author: AuditAuthor,
  access: Grant | readonly Grant[],
): Promise<{ isAdmin: boolean; accountId: string | null }> {
  if (author.type === 'SYSTEM') return { isAdmin: true, accountId: null };
  // A token acts within the rights of its owner, read again as well.
  const ownerId =
    author.type === 'ACCOUNT'
      ? author.id
      : (await tx.apiToken.findFirst({ where: { id: author.id, revokedAt: null }, select: { ownerId: true } }))?.ownerId;
  const account = ownerId ? await findActiveAccount(tx, ownerId) : null;
  if (!account || !canAccess(account, access)) {
    throw new ApiError(403, 'forbidden', 'Not allowed for this account');
  }
  return { isAdmin: canAccess(account, 'ADMIN'), accountId: account.id };
}

/**
 * The schools a caller is limited to: none (null) when it holds one of the wider grants, its own
 * when it opens the route as a head of list only.
 */
export function ownSchoolsOnly(account: SignedInAccount, wider: readonly Grant[]): string[] | null {
  return wider.some((grant) => holds(account, grant)) ? null : account.headOfListSchoolIds;
}

/** Refuses a school outside the caller's own, when it is limited to them. */
export function requireOwnSchool(schools: string[] | null, schoolId: string | null): void {
  if (schools && (!schoolId || !schools.includes(schoolId))) {
    throw new ApiError(403, 'forbidden', 'Not allowed for this account');
  }
}

/** The account acting, read again inside a write: a token's owner. */
export async function stillActingAccount(tx: Transaction, author: AuditAuthor): Promise<SignedInAccount | null> {
  if (author.type === 'SYSTEM') return null;
  const ownerId =
    author.type === 'ACCOUNT'
      ? author.id
      : (await tx.apiToken.findFirst({ where: { id: author.id, revokedAt: null }, select: { ownerId: true } }))?.ownerId;
  return ownerId ? findActiveAccount(tx, ownerId) : null;
}

/** A token needs the scope of the route and an owner who may call it: both, never either. */
export function canTokenAccess(
  { token, account }: TokenCaller,
  { access, scope }: { access?: Access; scope?: Scope },
): boolean {
  if (access === 'token') return true;
  if (scope === IMPORT_SCOPE && account.role !== 'ADMIN') return false;
  return Boolean(access && scope && token.scopes.includes(scope) && canAccess(account, access));
}

/** Whether the request comes from a migration: a token holding `import:write`, of an administrator. */
export function isMigration(request: FastifyRequest): boolean {
  return Boolean(request.apiToken?.scopes.includes(IMPORT_SCOPE) && request.account?.role === 'ADMIN');
}

/** Refuses what only a migration may write, to any other token and to the back-office. */
export function requireMigration(request: FastifyRequest, what: string): void {
  if (!isMigration(request)) throw new ApiError(403, 'import_only', `${what}: only a migration token may write this`);
}

function refuseUnauthenticated(reply: FastifyReply, message: string) {
  return reply.code(401).send({ error: 'unauthenticated', message });
}

/**
 * Denies by default: a route that does not declare `config.access` stops the application from
 * starting. Call it before registering any route.
 */
export function enforceAccess(app: FastifyInstance): void {
  app.decorateRequest('account', null);
  app.decorateRequest('apiToken', null);

  app.addHook('onRoute', (route) => {
    const { access, scope, isWebhook } = route.config ?? {};
    const name = `Route ${String(route.method)} ${route.url}`;
    if (!access?.length) throw new Error(`${name} declares no access rule`);
    if (isWebhook && access !== 'public') throw new Error(`${name} is a webhook: its secret is its access rule`);
    if (scope && (access === 'public' || access === 'token')) {
      throw new Error(`${name} declares a scope without a role`);
    }
  });

  async function admitToken(request: FastifyRequest, reply: FastifyReply, secret: string) {
    // Two identities in one request: refuse rather than guess which one was meant.
    if (request.headers.cookie) {
      return reply.code(400).send({
        error: 'ambiguous_credentials',
        message: 'Send an API token or a cookie, not both',
      });
    }
    const caller = await findTokenCaller(app.db, secret);
    if (!caller) {
      reply.header('www-authenticate', 'Bearer error="invalid_token"');
      return refuseUnauthenticated(reply, 'Invalid, expired or revoked API token');
    }
    if (!canTokenAccess(caller, request.routeOptions.config)) {
      return reply.code(403).send(INSUFFICIENT_SCOPE);
    }
    request.account = caller.account;
    request.apiToken = caller.token;
  }

  // Before the body is even read: an unknown caller learns nothing from validation errors.
  app.addHook('onRequest', async (request, reply) => {
    if (request.is404) return;
    const { access } = request.routeOptions.config;
    if (access === 'public') return;

    reply.header('cache-control', 'no-store');
    const secret = bearerOf(request);
    if (secret !== null) return admitToken(request, reply, secret);
    if (access === 'token') {
      reply.header('www-authenticate', 'Bearer');
      return refuseUnauthenticated(reply, 'API token required');
    }

    const account = await findSignedInAccount(app, request);
    if (!account) return refuseUnauthenticated(reply, 'Sign-in required');
    if (!access || !canAccess(account, access)) {
      return reply.code(403).send({ error: 'forbidden', message: 'Not allowed for this account' });
    }
    request.account = account;
  });
}

/** The caller of a route that is not public. */
export function callerOf(request: FastifyRequest): SignedInAccount {
  if (!request.account) throw new Error('callerOf() used on a public route');
  return request.account;
}

/** Who to name in the audit log: the token when there is one, not its owner. */
export function authorOf(request: FastifyRequest): AuditAuthor {
  return request.apiToken
    ? { type: 'TOKEN', id: request.apiToken.id }
    : { type: 'ACCOUNT', id: callerOf(request).id };
}
