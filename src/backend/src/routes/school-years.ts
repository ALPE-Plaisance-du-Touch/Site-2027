import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import type { SchoolYear } from '../generated/prisma/client.js';
import {
  createSchoolYear,
  deleteSchoolYear,
  labelOfYear,
  statusOfYear,
  updateSchoolYear,
  type YearSettings,
} from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';

// The association was founded in 1987: no year of its archive can be older.
const OLDEST_YEAR = 1987;
const NEWEST_YEAR = 2100;
const MAX_FEE_CENTS = 100_000;
const MAX_SLUG_LENGTH = 120;
const MAX_ID_LENGTH = 64;

const READ = { access: 'BUREAU', scope: 'reference:read' } as const;
const WRITE = { access: 'BUREAU', scope: 'reference:write' } as const;

const firstYearSchema = {
  type: 'integer',
  minimum: OLDEST_YEAR,
  maximum: NEWEST_YEAR,
  description: '2026 for 2026-2027',
} as const;

const settingsProperties = {
  feeCents: {
    type: ['integer', 'null'],
    minimum: 0,
    maximum: MAX_FEE_CENTS,
    description: 'Membership fee of a family, in cents. Null until it has been decided',
  },
  helloAssoFormSlug: {
    type: ['string', 'null'],
    maxLength: MAX_SLUG_LENGTH,
    pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
    description: 'End of the address of the HelloAsso membership form',
  },
} as const;

const yearProperties = {
  id: { type: 'string' },
  firstYear: firstYearSchema,
  label: { type: 'string', description: 'Like 2026-2027' },
  startsOn: { type: 'string', format: 'date' },
  endsOn: { type: 'string', format: 'date', description: 'Included' },
  status: {
    type: 'string',
    enum: ['upcoming', 'current', 'previous', 'archived'],
    description: 'Calculated from today, in Paris',
  },
  feeCents: { type: ['integer', 'null'] },
  helloAssoFormSlug: { type: ['string', 'null'] },
} as const;

const yearSchema = {
  type: 'object',
  required: Object.keys(yearProperties),
  additionalProperties: false,
  properties: yearProperties,
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

type WithId = { Params: { id: string } };

function present({ id, firstYear, feeCents, helloAssoFormSlug }: SchoolYear) {
  return {
    id,
    firstYear,
    label: labelOfYear(firstYear),
    startsOn: `${firstYear}-09-01`,
    endsOn: `${firstYear + 1}-08-31`,
    status: statusOfYear(firstYear),
    feeCents,
    helloAssoFormSlug,
  };
}

export async function schoolYearRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'List school years, newest first',
        tags: ['school-years'],
        querystring: { type: 'object', properties: pageQueryProperties },
        response: { 200: pageResponseSchema(yearSchema), ...refusals },
      },
    },
    async (request) => {
      const { page, pageSize } = request.query;
      const [years, total] = await Promise.all([
        app.db.schoolYear.findMany({
          orderBy: { firstYear: 'desc' },
          ...pageWindow({ page, pageSize }),
        }),
        app.db.schoolYear.count(),
      ]);
      return { items: years.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'Read a school year',
        tags: ['school-years'],
        params: idParamsSchema,
        response: { 200: yearSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const year = await app.db.schoolYear.findUnique({ where: { id: request.params.id } });
      if (!year) throw new ApiError(404, 'not_found', 'School year not found');
      return present(year);
    },
  );

  app.post<{ Body: YearSettings & { firstYear: number } }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create a school year',
        description: 'It runs from 1 September to 31 August. Its first year can never be changed.',
        tags: ['school-years'],
        body: {
          type: 'object',
          required: ['firstYear'],
          additionalProperties: false,
          properties: { firstYear: firstYearSchema, ...settingsProperties },
        },
        response: {
          201: yearSchema,
          400: errorResponseSchema,
          ...refusals,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const year = await createSchoolYear(app.db, authorOf(request), request.body);
      return reply.code(201).send(present(year));
    },
  );

  app.patch<WithId & { Body: YearSettings }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Change the fee or the HelloAsso campaign of a school year',
        tags: ['school-years'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: settingsProperties,
        },
        response: {
          200: yearSchema,
          400: errorResponseSchema,
          ...refusals,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request) =>
      present(
        await updateSchoolYear(app.db, authorOf(request), request.params.id, request.body),
      ),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a school year that nothing refers to',
        tags: ['school-years'],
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
      await deleteSchoolYear(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
