import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { AuditRecorder, Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { rightsSelect, withRights, type SignedInAccount } from './session.js';

// Makes a leaked token easy to recognise, for people and for secret scanners.
const TOKEN_MARK = 'alpe_';
const SECRET_BYTES = 32;
const PREFIX_LENGTH = TOKEN_MARK.length + 8;
const LAST_USE_PRECISION_MS = 60 * 1000;

const BEARER = /^bearer(?:\s+|$)/i;

export interface TokenCaller {
  token: { id: string; scopes: string[] };
  /** The owner: a token never does more than its owner could. */
  account: SignedInAccount;
}

function hashOf(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** A new token, and what the database keeps of it: enough to recognise it, not to use it. */
export function generateToken(): { secret: string; stored: { prefix: string; hash: string } } {
  const secret = TOKEN_MARK + randomBytes(SECRET_BYTES).toString('base64url');
  return { secret, stored: { prefix: secret.slice(0, PREFIX_LENGTH), hash: hashOf(secret) } };
}

/** The token a request carries, valid or not, or null. Other schemes are not ours to read. */
export function bearerOf(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  return header && BEARER.test(header) ? header.replace(BEARER, '').trim() : null;
}

/** Tokens that still work, as long as their owner is active. */
export function aliveTokens(now = new Date()): Prisma.ApiTokenWhereInput {
  return { revokedAt: null, expiresAt: { gt: now } };
}

/** The token and its owner, read from the database on each request: a change applies at once. */
export async function findTokenCaller(db: Database, secret: string): Promise<TokenCaller | null> {
  const now = new Date();
  const token = await db.apiToken.findFirst({
    where: {
      prefix: secret.slice(0, PREFIX_LENGTH),
      ...aliveTokens(now),
      owner: { disabledAt: null },
    },
    include: { owner: { select: rightsSelect() } },
  });
  if (!token || !timingSafeEqual(Buffer.from(token.hash), Buffer.from(hashOf(secret)))) {
    return null;
  }

  if (!token.lastUsedAt || now.getTime() - token.lastUsedAt.getTime() >= LAST_USE_PRECISION_MS) {
    // updateMany: the token may have been deleted meanwhile, which is no reason to fail.
    await db.apiToken.updateMany({ where: { id: token.id }, data: { lastUsedAt: now } });
  }
  return { token: { id: token.id, scopes: token.scopes }, account: withRights(token.owner) };
}

/** Revokes the tokens that still work among these. Returns how many. */
export async function revokeTokens(
  tx: Transaction,
  audit: AuditRecorder,
  where: Prisma.ApiTokenWhereInput,
): Promise<number> {
  const now = new Date();
  const tokens = await tx.apiToken.findMany({
    where: { ...where, ...aliveTokens(now) },
    select: { id: true },
  });
  for (const { id } of tokens) {
    await tx.apiToken.update({ where: { id }, data: { revokedAt: now } });
    await audit.record({
      action: 'REVOKE',
      objectType: 'API_TOKEN',
      objectId: id,
      summary: 'Jeton d’API révoqué',
    });
  }
  return tokens.length;
}
