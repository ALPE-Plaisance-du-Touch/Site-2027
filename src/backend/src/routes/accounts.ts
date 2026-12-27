import type { FastifyInstance } from 'fastify';
import {
  createAccount,
  deleteAccount,
  disableAccount,
  enableAccount,
  exportAccount,
  updateAccount,
  type AccountInput,
} from '../accounts/accounts.js';
import { readPhotoOf, setPhotoOf } from '../accounts/my-account.js';
import { authorOf } from '../auth/access.js';
import { cleanPortrait } from '../content/media.js';
import { ApiError } from '../errors.js';
import type { Prisma, Role, User } from '../generated/prisma/client.js';
import { errorResponseSchema } from './errors.js';
import { photoSchema } from './my-account.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';
import { UPLOAD_BODY_LIMIT, acceptUploads, readUpload } from './uploads.js';

const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_ID_LENGTH = 64;

const ADMIN_ONLY = { access: 'ADMIN' } as const;
const ADMIN_OR_TOKEN = { access: 'ADMIN', scope: 'accounts:read' } as const;

const roleSchema = { type: 'string', enum: ['READER', 'EDITOR', 'ADMIN'] } as const;
const statusSchema = { type: 'string', enum: ['active', 'disabled'] } as const;
const dateSchema = { type: 'string', format: 'date-time' } as const;
const nullableDateSchema = { type: ['string', 'null'], format: 'date-time' } as const;

const accountSchema = {
  type: 'object',
  required: ['id', 'name', 'email', 'role', 'status', 'origin', 'guardianId', 'createdAt'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    role: roleSchema,
    status: statusSchema,
    origin: { type: 'string', enum: ['ADMINISTRATOR', 'MEMBER_SIGN_IN'] },
    // The identifier alone: tokens read accounts, and no scope opens guardians.
    guardianId: { type: ['string', 'null'] },
    createdAt: dateSchema,
    disabledAt: nullableDateSchema,
    lastLoginAt: nullableDateSchema,
  },
} as const;

const inputProperties = {
  // At least one character that is not a space.
  name: { type: 'string', maxLength: MAX_NAME_LENGTH, pattern: '\\S' },
  email: { type: 'string', format: 'email', maxLength: MAX_EMAIL_LENGTH },
  role: roleSchema,
  guardianId: {
    type: ['string', 'null'],
    maxLength: MAX_ID_LENGTH,
    description: 'The person behind the account, whose mandates give it rights',
  },
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const refusalsOnOne = {
  ...refusals,
  404: errorResponseSchema,
  409: errorResponseSchema,
} as const;

interface ListQuery extends PageQuery {
  search?: string;
  role?: Role;
  status?: 'active' | 'disabled';
}

type WithId = { Params: { id: string } };

function present(account: User) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    status: account.disabledAt ? 'disabled' : 'active',
    origin: account.origin,
    guardianId: account.guardianId,
    createdAt: account.createdAt.toISOString(),
    disabledAt: account.disabledAt?.toISOString() ?? null,
    lastLoginAt: account.lastLoginAt?.toISOString() ?? null,
  };
}

function trimName<Input extends Partial<AccountInput>>(input: Input): Input {
  return input.name === undefined ? input : { ...input, name: input.name.trim() };
}

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  await acceptUploads(app);

  app.get<{ Querystring: ListQuery }>(
    '/',
    {
      config: ADMIN_OR_TOKEN,
      schema: {
        summary: 'List accounts',
        tags: ['accounts'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string', maxLength: MAX_NAME_LENGTH, description: 'Name or e-mail' },
            role: roleSchema,
            status: statusSchema,
            ...pageQueryProperties,
          },
        },
        response: { 200: pageResponseSchema(accountSchema), ...refusals },
      },
    },
    async (request) => {
      const { search, role, status, page, pageSize } = request.query;
      const term = search?.trim();
      const where: Prisma.UserWhereInput = {
        ...(role && { role }),
        ...(status && { disabledAt: status === 'active' ? null : { not: null } }),
        ...(term && {
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { email: { contains: term, mode: 'insensitive' } },
          ],
        }),
      };
      const [accounts, total] = await Promise.all([
        app.db.user.findMany({
          where,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.user.count({ where }),
      ]);
      return { items: accounts.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: ADMIN_OR_TOKEN,
      schema: {
        summary: 'Read an account',
        tags: ['accounts'],
        params: idParamsSchema,
        response: { 200: accountSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const account = await app.db.user.findUnique({ where: { id: request.params.id } });
      if (!account) throw new ApiError(404, 'not_found', 'Account not found');
      return present(account);
    },
  );

  app.get<WithId>(
    '/:id/export',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Export everything stored about the person',
        description: 'Answers a request for access to personal data. Holds no secret.',
        tags: ['accounts'],
        params: idParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['account', 'guardian', 'sessions', 'linkedSignIns', 'apiTokens', 'auditLog'],
            properties: {
              account: { type: 'object', additionalProperties: true },
              guardian: {
                type: ['object', 'null'],
                additionalProperties: true,
                description: 'The linked person and their mandates',
              },
              sessions: { type: 'array', items: { type: 'object', additionalProperties: true } },
              linkedSignIns: {
                type: 'array',
                items: { type: 'object', additionalProperties: true },
              },
              apiTokens: { type: 'array', items: { type: 'object', additionalProperties: true } },
              auditLog: { type: 'array', items: { type: 'object', additionalProperties: true } },
            },
          },
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    (request) => exportAccount(app.db, request.params.id),
  );

  app.post<{ Body: AccountInput }>(
    '/',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Create an account',
        tags: ['accounts'],
        body: {
          type: 'object',
          // The role is always a choice, never a default.
          required: ['name', 'email', 'role'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: {
          201: accountSchema,
          400: errorResponseSchema,
          ...refusals,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const account = await createAccount(app.db, authorOf(request), trimName(request.body));
      return reply.code(201).send(present(account));
    },
  );

  app.patch<WithId & { Body: Partial<AccountInput> }>(
    '/:id',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Change the name, e-mail address, role or person of an account',
        description:
          'A new e-mail address closes every session, unlinks Google and revokes API tokens.',
        tags: ['accounts'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 200: accountSchema, 400: errorResponseSchema, ...refusalsOnOne },
      },
    },
    async (request) =>
      present(
        await updateAccount(
          app.db,
          authorOf(request),
          request.params.id,
          trimName(request.body),
        ),
      ),
  );

  app.post<WithId>(
    '/:id/disable',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Disable an account, close its sessions and revoke its API tokens',
        tags: ['accounts'],
        params: idParamsSchema,
        response: { 200: accountSchema, ...refusalsOnOne },
      },
    },
    async (request) =>
      present(await disableAccount(app.db, authorOf(request), request.params.id)),
  );

  app.post<WithId>(
    '/:id/enable',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Enable a disabled account',
        tags: ['accounts'],
        params: idParamsSchema,
        response: { 200: accountSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => present(await enableAccount(app.db, authorOf(request), request.params.id)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Delete a disabled account',
        tags: ['accounts'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnOne },
      },
    },
    async (request, reply) => {
      await deleteAccount(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );

  const photoSaved = { 204: { type: 'null', description: 'Done' }, ...refusalsOnOne } as const;

  app.get<WithId>(
    '/:id/photo',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Read the photo of an account, which its mandates carry',
        tags: ['accounts'],
        params: idParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['hasMandate', 'photo'],
            additionalProperties: false,
            properties: {
              hasMandate: { type: 'boolean', description: 'Without one, no page shows a photo' },
              photo: photoSchema,
            },
          },
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    (request) => readPhotoOf(app.db, request.params.id),
  );

  app.put<WithId>(
    '/:id/photo',
    {
      config: ADMIN_ONLY,
      bodyLimit: UPLOAD_BODY_LIMIT,
      schema: {
        summary: 'Replace the photo of an account',
        description: 'A multipart form with one image, cut to a square. Shown with the display consent only.',
        tags: ['accounts'],
        params: idParamsSchema,
        consumes: ['multipart/form-data'],
        response: { ...photoSaved, 400: errorResponseSchema, 413: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const { data } = await readUpload(app, request);
      await setPhotoOf(app.db, authorOf(request), request.params.id, await cleanPortrait(data));
      return reply.code(204).send();
    },
  );

  app.delete<WithId>(
    '/:id/photo',
    {
      config: ADMIN_ONLY,
      schema: {
        summary: 'Remove the photo of an account',
        tags: ['accounts'],
        params: idParamsSchema,
        response: photoSaved,
      },
    },
    async (request, reply) => {
      await setPhotoOf(app.db, authorOf(request), request.params.id, null);
      return reply.code(204).send();
    },
  );
}
