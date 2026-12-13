import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import {
  ARCHIVE_MANAGERS,
  BREAKDOWNS,
  deleteTypedArchive,
  generateArchive,
  typeArchive,
  type ArchiveCounts,
} from '../management/annual-archive.js';
import { currentFirstYear } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';

const READ = { access: ARCHIVE_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: ARCHIVE_MANAGERS, scope: 'management:write' } as const;
// Far beyond the families of a parents' association, and the money it handles, in cents.
const MAX_COUNT = 100_000;
const MAX_CENTS = 100_000_000;
const MAX_LINES = 60;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const countList = {
  type: 'array',
  maxItems: MAX_LINES,
  items: objectOf({ key: { type: 'string', minLength: 1, maxLength: 80 }, count: { type: 'integer', minimum: 0, maximum: MAX_COUNT } }),
} as const;

const countsSchema = objectOf({
  memberFamilies: { type: 'integer', minimum: 0, maximum: MAX_COUNT },
  ...(Object.fromEntries(BREAKDOWNS.map((name) => [name, countList])) as Record<(typeof BREAKDOWNS)[number], typeof countList>),
  feesCents: { type: 'integer', minimum: 0, maximum: MAX_CENTS },
  donationsCents: { type: 'integer', minimum: 0, maximum: MAX_CENTS },
});

const archiveSchema = objectOf({
  firstYear: { type: 'integer' },
  origin: { type: 'string', enum: ['GENERATED', 'TYPED'] },
  generatedAt: { type: 'string', format: 'date-time' },
  counts: countsSchema,
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const yearParams = objectOf({ firstYear: { type: 'integer', minimum: 2000, maximum: 2100 } });

const present = ({ firstYear, origin, generatedAt, counts }: { firstYear: number; origin: string; generatedAt: Date; counts: unknown }) => ({
  firstYear,
  origin,
  generatedAt: generatedAt.toISOString(),
  counts: counts as ArchiveCounts,
});

export async function annualArchiveRoutes(app: FastifyInstance): Promise<void> {
  const tags = ['archives'];

  app.get('/', {
    config: READ,
    schema: {
      summary: 'The annual archives, newest first: counts only, kept without limit',
      tags,
      response: {
        200: objectOf({ items: { type: 'array', items: objectOf({ firstYear: { type: 'integer' }, origin: { type: 'string', enum: ['GENERATED', 'TYPED'] }, generatedAt: { type: 'string', format: 'date-time' } }) } }),
        ...refusals,
      },
    },
  }, async () => {
    const archives = await app.db.annualArchive.findMany({ orderBy: { firstYear: 'desc' }, select: { firstYear: true, origin: true, generatedAt: true } });
    return { items: archives.map(({ generatedAt, ...archive }) => ({ ...archive, generatedAt: generatedAt.toISOString() })) };
  });

  app.get<{ Params: { firstYear: number } }>('/:firstYear', {
    config: READ,
    schema: { summary: 'The archive of a year', tags, params: yearParams, response: { 200: archiveSchema, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema } },
  }, async (request) => {
    const archive = await app.db.annualArchive.findUnique({ where: { firstYear: request.params.firstYear } });
    if (!archive) throw new ApiError(404, 'not_found', 'No archive for this year');
    return present(archive);
  });

  app.post('/generate', {
    config: WRITE,
    schema: {
      summary: 'Generate the archive of the year in progress, or generate it again',
      description: 'The site does it by itself on 25 June. A year typed by hand is never replaced.',
      tags,
      response: { 200: archiveSchema, ...refusals, 409: errorResponseSchema },
    },
  }, async (request) => present(await generateArchive(app.db, authorOf(request), currentFirstYear())));

  app.put<{ Params: { firstYear: number }; Body: ArchiveCounts }>('/:firstYear', {
    config: WRITE,
    schema: {
      summary: 'Type the counts of a year before the site',
      description: 'Counts under 5 are grouped as OTHERS, as in a generated archive. A generated year is never replaced.',
      tags,
      params: yearParams,
      body: countsSchema,
      response: { 200: archiveSchema, 400: errorResponseSchema, ...refusals, 409: errorResponseSchema },
    },
  }, async (request) => present(await typeArchive(app.db, authorOf(request), request.params.firstYear, request.body)));

  app.delete<{ Params: { firstYear: number } }>('/:firstYear', {
    config: WRITE,
    schema: {
      summary: 'Delete a year typed by hand; a generated one stays',
      tags,
      params: yearParams,
      response: { 204: { type: 'null', description: 'Deleted' }, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
    },
  }, async (request, reply) => {
    await deleteTypedArchive(app.db, authorOf(request), request.params.firstYear);
    return reply.code(204).send();
  });
}
