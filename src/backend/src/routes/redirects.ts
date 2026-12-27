import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  MAX_ADDRESS_LENGTH,
  MAX_BATCH,
  createRedirects,
  deleteRedirect,
  updateRedirect,
  type RedirectInput,
} from '../content/redirects.js';
import { ApiError } from '../errors.js';
import type { Prisma, Redirect } from '../generated/prisma/client.js';
import { idParamsSchema, refusals, refusalsOnOne, refusalsOnWrite, type WithId } from './content-schemas.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

/** Former addresses of the site: technical administrators, and the migration scripts' tokens. */
const READ = { access: 'ADMIN', scope: 'content:read' } as const;
const WRITE = { access: 'ADMIN', scope: 'content:write' } as const;
const tags = ['redirects'];

const MAX_SEARCH_LENGTH = 200;

const address = { type: 'string', minLength: 1, maxLength: MAX_ADDRESS_LENGTH, pattern: '\\S' } as const;
const inputProperties = {
  source: { ...address, description: 'A path of the former site, like /lassociation/lequipe-alpe/' },
  target: { ...address, description: 'A path of the site, like /association/equipe, or an https address' },
  permanent: { type: 'boolean', description: '301 when true (the default), 302 otherwise' },
} as const;

const redirectSchema = {
  type: 'object',
  required: ['id', 'source', 'target', 'permanent', 'createdAt', 'updatedAt'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    source: { type: 'string', description: 'Normalised: path only, decoded, lower case, no final slash' },
    target: { type: 'string' },
    permanent: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const;

const present = ({ id, source, target, permanent, createdAt, updatedAt }: Redirect) => ({
  id,
  source,
  target,
  permanent,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
});

export async function redirectRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery & { search?: string } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'List the redirects, newest first',
        tags,
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: {
            search: { type: 'string', maxLength: MAX_SEARCH_LENGTH, description: 'Part of either address' },
            ...pageQueryProperties,
          },
        },
        response: { 200: pageResponseSchema(redirectSchema), ...refusals },
      },
    },
    async (request) => {
      const { search, page, pageSize } = request.query;
      const term = search?.trim();
      const where: Prisma.RedirectWhereInput = term
        ? {
            OR: [
              { source: { contains: term.toLowerCase() } },
              { target: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        app.db.redirect.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { source: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.redirect.count({ where }),
      ]);
      return { items: items.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'Read a redirect',
        tags,
        params: idParamsSchema,
        response: { 200: redirectSchema, ...refusalsOnOne },
      },
    },
    async (request) => {
      const redirect = await app.db.redirect.findUnique({ where: { id: request.params.id } });
      if (!redirect) throw new ApiError(404, 'not_found', 'Redirect not found');
      return present(redirect);
    },
  );

  app.post<{ Body: RedirectInput }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create a redirect',
        description:
          'Refused: the home page, /api, /_next, /admin and the sign-in and personal pages as sources (reserved_source); a destination ' +
          'that is itself redirected (target_is_source), a source another redirect leads to ' +
          '(source_is_target), an http:// destination (insecure_target); a source already redirected ' +
          '(409 source_taken).',
        tags,
        body: {
          type: 'object',
          required: ['source', 'target'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: redirectSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const [redirect] = await createRedirects(app.db, authorOf(request), [request.body]);
      return reply.code(201).send(present(redirect as Redirect));
    },
  );

  app.post<{ Body: { items: RedirectInput[] } }>(
    '/batch',
    {
      config: WRITE,
      schema: {
        summary: 'Create up to 500 redirects in one call',
        description: 'All of them or none, with the refusals of one; one line of the audit log.',
        tags,
        body: {
          type: 'object',
          required: ['items'],
          additionalProperties: false,
          properties: {
            items: {
              type: 'array',
              minItems: 1,
              maxItems: MAX_BATCH,
              items: {
                type: 'object',
                required: ['source', 'target'],
                additionalProperties: false,
                properties: inputProperties,
              },
            },
          },
        },
        response: {
          201: {
            type: 'object',
            required: ['count'],
            additionalProperties: false,
            properties: { count: { type: 'integer' } },
          },
          ...refusalsOnWrite,
        },
      },
    },
    async (request, reply) => {
      const created = await createRedirects(app.db, authorOf(request), request.body.items);
      return reply.code(201).send({ count: created.length });
    },
  );

  app.patch<WithId & { Body: Partial<RedirectInput> }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Change a redirect',
        description: 'Refused as its creation is.',
        tags,
        params: idParamsSchema,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: inputProperties },
        response: { 200: redirectSchema, ...refusalsOnWrite },
      },
    },
    async (request) => present(await updateRedirect(app.db, authorOf(request), request.params.id, request.body)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a redirect',
        tags,
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deleteRedirect(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
