import type { FastifyInstance } from 'fastify';
import { writeAccounts } from '../accounts/accounts.js';
import { authorOf, callerOf } from '../auth/access.js';
import { generateToken, revokeTokens } from '../auth/api-token.js';
import { SCOPES, type Scope } from '../auth/scopes.js';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { errorResponseSchema } from './errors.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';

const MAX_LABEL_LENGTH = 80;
const MAX_ID_LENGTH = 64;
const MAX_LIFETIME_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// No scope: a token can never create, list or revoke tokens.
const ADMIN_ONLY = { access: 'ADMIN' } as const;

const dateSchema = { type: 'string', format: 'date-time' } as const;
const nullableDateSchema = { type: ['string', 'null'], format: 'date-time' } as const;
const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const tokenProperties = {
  id: { type: 'string' },
  label: { type: 'string' },
  prefix: { type: 'string', description: 'Start of the token, to recognise it' },
  scopes: { type: 'array', items: { type: 'string' } },
  status: { type: 'string', enum: ['active', 'expired', 'revoked'] },
  owner: {
    type: 'object',
    required: ['id', 'name'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, name: { type: 'string' } },
  },
  createdAt: dateSchema,
  expiresAt: dateSchema,
  lastUsedAt: nullableDateSchema,
  revokedAt: nullableDateSchema,
} as const;

const tokenSchema = {
  type: 'object',
  required: Object.keys(tokenProperties),
  additionalProperties: false,
  properties: tokenProperties,
} as const;

const createdTokenSchema = {
  ...tokenSchema,
  required: [...tokenSchema.required, 'token'],
  properties: {
    ...tokenProperties,
    token: { type: 'string', description: 'The token itself. Shown here and never again' },
  },
} as const;

interface TokenInput {
  label: string;
  scopes: Scope[];
  expiresInDays: number;
}

const WITH_OWNER = { owner: { select: { id: true, name: true } } } as const;
type TokenWithOwner = Prisma.ApiTokenGetPayload<{ include: typeof WITH_OWNER }>;

function statusOf({ revokedAt, expiresAt }: TokenWithOwner) {
  if (revokedAt) return 'revoked';
  return expiresAt > new Date() ? 'active' : 'expired';
}

function present(token: TokenWithOwner) {
  return {
    id: token.id,
    label: token.label,
    prefix: token.prefix,
    scopes: token.scopes,
    status: statusOf(token),
    owner: token.owner,
    createdAt: token.createdAt.toISOString(),
    expiresAt: token.expiresAt.toISOString(),
    lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
    revokedAt: token.revokedAt?.toISOString() ?? null,
  };
}

/** For signed-in administrators. Writes share the lock of the accounts they depend on. */
export async function apiTokenRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery }>(
    '/',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'List API tokens, newest first',
        tags: ['api-tokens'],
        querystring: { type: 'object', properties: pageQueryProperties },
        response: { 200: pageResponseSchema(tokenSchema), ...refusals },
      },
    },
    async (request) => {
      const { page, pageSize } = request.query;
      const [tokens, total] = await Promise.all([
        app.db.apiToken.findMany({
          include: WITH_OWNER,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          ...pageWindow(request.query),
        }),
        app.db.apiToken.count(),
      ]);
      return { items: tokens.map(present), total, page, pageSize };
    },
  );

  app.post<{ Body: TokenInput }>(
    '/',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Create an API token, owned by the caller',
        tags: ['api-tokens'],
        body: {
          type: 'object',
          required: ['label', 'scopes', 'expiresInDays'],
          additionalProperties: false,
          properties: {
            // At least one character that is not a space.
            label: { type: 'string', maxLength: MAX_LABEL_LENGTH, pattern: '\\S' },
            scopes: {
              type: 'array',
              minItems: 1,
              uniqueItems: true,
              items: { type: 'string', enum: SCOPES },
            },
            expiresInDays: { type: 'integer', minimum: 1, maximum: MAX_LIFETIME_DAYS },
          },
        },
        response: { 201: createdTokenSchema, 400: errorResponseSchema, ...refusals },
      },
    },
    async (request, reply) => {
      const { label, scopes, expiresInDays } = request.body;
      const ownerId = callerOf(request).id;
      const { secret, stored } = generateToken();

      const token = await writeAccounts(app.db, authorOf(request), async (tx, audit) => {
        // Under the lock: the caller may have been disabled or demoted since the access check.
        const owner = await tx.user.count({
          where: { id: ownerId, role: 'ADMIN', disabledAt: null },
        });
        if (owner === 0) throw new ApiError(403, 'forbidden', 'Not allowed for this account');

        const now = new Date();
        const created = await tx.apiToken.create({
          data: {
            ...stored,
            label: label.trim(),
            scopes,
            ownerId,
            createdAt: now,
            expiresAt: new Date(now.getTime() + expiresInDays * DAY_MS),
          },
          include: WITH_OWNER,
        });
        await audit.record({
          action: 'CREATE',
          objectType: 'API_TOKEN',
          objectId: created.id,
          summary: `Jeton d’API créé (durée : ${expiresInDays} j, portée : ${scopes.join(', ')})`,
        });
        return created;
      });
      return reply.code(201).send({ ...present(token), token: secret });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/:id',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Read an API token, without its secret',
        tags: ['api-tokens'],
        params: idParamsSchema,
        response: { 200: tokenSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const token = await app.db.apiToken.findUnique({
        where: { id: request.params.id },
        include: WITH_OWNER,
      });
      if (!token) throw new ApiError(404, 'not_found', 'API token not found');
      return present(token);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/:id/revoke',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Revoke an API token, for good',
        tags: ['api-tokens'],
        params: idParamsSchema,
        response: { 200: tokenSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) =>
      writeAccounts(app.db, authorOf(request), async (tx, audit) => {
        const { id } = request.params;
        if ((await revokeTokens(tx, audit, { id })) === 0) audit.nothingToRecord();
        const token = await tx.apiToken.findUnique({ where: { id }, include: WITH_OWNER });
        if (!token) throw new ApiError(404, 'not_found', 'API token not found');
        return present(token);
      }),
  );
}
