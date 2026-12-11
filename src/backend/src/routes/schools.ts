import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import type { Prisma, SchoolType } from '../generated/prisma/client.js';
import {
  WITH_ATTACHMENT,
  createSchool,
  deleteSchool,
  typesListedAs,
  updateSchool,
  type NewSchool,
  type SchoolInput,
  type SchoolRecord,
} from '../reference/schools.js';
import { richInput } from '../content/publication.js';
import { mediaIdSchema, richInputSchema, richOutputSchema } from './content-schemas.js';
import { errorResponseSchema } from './errors.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';

const MAX_NAME_LENGTH = 160;
const MAX_LINE_LENGTH = 200;
const MAX_TEXT_LENGTH = 500;
const MAX_PHONE_LENGTH = 30;
const MAX_EMAIL_LENGTH = 254;
const MAX_ID_LENGTH = 64;

// The bureau attaches vice-presidencies to schools.
const READ = { access: ['EDITOR', 'BUREAU'], scope: 'reference:read' } as const;
const WRITE = { access: 'EDITOR', scope: 'reference:write' } as const;

const typeSchema = {
  type: 'string',
  enum: ['NURSERY', 'ELEMENTARY', 'PRIMARY', 'MIDDLE', 'HIGH'],
} as const;

// At least one character that is not a space.
const requiredText = (maxLength: number) =>
  ({ type: 'string', maxLength, pattern: '\\S' }) as const;
const optionalText = (maxLength: number, description?: string) =>
  ({
    ...requiredText(maxLength),
    type: ['string', 'null'],
    ...(description && { description }),
  }) as const;

const inputProperties = {
  shortName: { ...requiredText(MAX_NAME_LENGTH), description: 'For menus and lists' },
  fullName: { ...requiredText(MAX_NAME_LENGTH), description: 'Title of the public page' },
  slug: {
    type: 'string',
    maxLength: MAX_NAME_LENGTH,
    pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
    description: 'Last part of the address of the public page',
  },
  type: typeSchema,
  town: requiredText(MAX_LINE_LENGTH),
  active: { type: 'boolean' },
  attachedToId: {
    type: ['string', 'null'],
    maxLength: MAX_ID_LENGTH,
    description: 'The middle school of a school, or the high school of a middle school',
  },
  helloAssoLabel: optionalText(
    MAX_LINE_LENGTH,
    'Exact answer in the HelloAsso form. Matches an order to this school',
  ),
  postalAddress: optionalText(MAX_TEXT_LENGTH),
  phone: {
    type: ['string', 'null'],
    maxLength: MAX_PHONE_LENGTH,
    pattern: '^\\s*\\+?[0-9][0-9 .]*$',
  },
  email: { type: ['string', 'null'], format: 'email', maxLength: MAX_EMAIL_LENGTH },
  website: {
    type: ['string', 'null'],
    format: 'uri',
    // It becomes a link on the public site: nothing that a browser would run.
    pattern: '^https?://[^/\\s]+',
    maxLength: MAX_LINE_LENGTH,
  },
  headName: optionalText(MAX_LINE_LENGTH, 'Name of the head, shown to parents'),
  hours: optionalText(MAX_TEXT_LENGTH),
  size: optionalText(MAX_LINE_LENGTH, 'Like "5 classes"'),
  photoId: { ...mediaIdSchema, description: 'An image of the library' },
  information: {
    // Null first: the string branch would otherwise take it, coerced to an empty text.
    anyOf: [{ type: 'null' }, ...richInputSchema.anyOf],
    description: 'Additional information: Tiptap JSON from the closed list of blocks, or Markdown',
  },
} as const;

const schoolProperties = {
  id: { type: 'string' },
  shortName: { type: 'string' },
  fullName: { type: 'string' },
  slug: { type: 'string' },
  type: typeSchema,
  town: { type: 'string' },
  active: { type: 'boolean' },
  attachedTo: {
    type: ['object', 'null'],
    required: ['id', 'shortName'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, shortName: { type: 'string' } },
  },
  helloAssoLabel: { type: ['string', 'null'] },
  postalAddress: { type: ['string', 'null'] },
  phone: { type: ['string', 'null'] },
  email: { type: ['string', 'null'] },
  website: { type: ['string', 'null'] },
  headName: { type: ['string', 'null'] },
  hours: { type: ['string', 'null'] },
  size: { type: ['string', 'null'] },
  photoId: { type: ['string', 'null'] },
  information: { ...richOutputSchema, type: ['object', 'null'] },
} as const;

const schoolSchema = {
  type: 'object',
  required: Object.keys(schoolProperties),
  additionalProperties: false,
  properties: schoolProperties,
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

type WithId = { Params: { id: string } };

interface ListQuery extends PageQuery {
  search?: string;
  type?: SchoolType;
  active?: boolean;
}

function present(school: SchoolRecord) {
  const { createdAt: _createdAt, updatedAt: _updatedAt, attachedToId: _id, ...fields } = school;
  return fields;
}

type SchoolBody = Partial<Omit<SchoolInput, 'information'>> & { information?: unknown };

/** Texts trimmed, additional information checked against the closed list of blocks. */
function toInput<Body extends SchoolBody>(body: Body) {
  const { information, ...fields } = body;
  const trimmed = Object.fromEntries(
    Object.entries(fields).map(([field, value]) => [
      field,
      typeof value === 'string' ? value.trim() : value,
    ]),
  ) as Omit<Body, 'information'>;
  return {
    ...trimmed,
    ...(information !== undefined && {
      information: information === null ? null : richInput(information),
    }),
  };
}

export async function schoolRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: ListQuery }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'List schools by name',
        tags: ['schools'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string', maxLength: MAX_NAME_LENGTH, description: 'Name or town' },
            type: {
              ...typeSchema,
              description: 'PRIMARY schools are listed with NURSERY and with ELEMENTARY ones',
            },
            active: { type: 'boolean' },
            ...pageQueryProperties,
          },
        },
        response: { 200: pageResponseSchema(schoolSchema), ...refusals },
      },
    },
    async (request) => {
      const { search, type, active, page, pageSize } = request.query;
      const term = search?.trim();
      const matches = { contains: term ?? '', mode: 'insensitive' } as const;
      const where: Prisma.SchoolWhereInput = {
        ...(type && { type: { in: typesListedAs(type) } }),
        ...(active !== undefined && { active }),
        ...(term && { OR: [{ shortName: matches }, { fullName: matches }, { town: matches }] }),
      };
      const [schools, total] = await Promise.all([
        app.db.school.findMany({
          where,
          include: WITH_ATTACHMENT,
          orderBy: [{ shortName: 'asc' }, { type: 'asc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.school.count({ where }),
      ]);
      return { items: schools.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'Read a school',
        tags: ['schools'],
        params: idParamsSchema,
        response: { 200: schoolSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const school = await app.db.school.findUnique({
        where: { id: request.params.id },
        include: WITH_ATTACHMENT,
      });
      if (!school) throw new ApiError(404, 'not_found', 'School not found');
      return present(school);
    },
  );

  app.post<{ Body: SchoolBody & Pick<NewSchool, 'shortName' | 'fullName' | 'slug' | 'type' | 'town'> }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create a school',
        tags: ['schools'],
        body: {
          type: 'object',
          required: ['shortName', 'fullName', 'slug', 'type', 'town'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: {
          201: schoolSchema,
          400: errorResponseSchema,
          ...refusals,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const school = await createSchool(app.db, authorOf(request), toInput(request.body));
      return reply.code(201).send(present(school));
    },
  );

  app.patch<WithId & { Body: SchoolBody }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Change a school, or make it inactive',
        tags: ['schools'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: inputProperties,
        },
        response: {
          200: schoolSchema,
          400: errorResponseSchema,
          ...refusals,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request) =>
      present(
        await updateSchool(
          app.db,
          authorOf(request),
          request.params.id,
          toInput(request.body),
        ),
      ),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a school that nothing refers to',
        tags: ['schools'],
        params: idParamsSchema,
        response: {
          204: { type: 'null', description: 'Deleted' },
          ...refusals,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await deleteSchool(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
