import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  NEWS_INCLUDE,
  createNews,
  deleteNews,
  publishNews,
  unpublishNews,
  updateNews,
  type NewsInput,
  type NewsRecord,
} from '../content/news.js';
import { richInput, whereStatus, type PublicationStatus } from '../content/publication.js';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  CONTENT_READ,
  CONTENT_WRITE,
  MAX_ID_LENGTH,
  idParamsSchema,
  mediaIdSchema,
  optionalText,
  publicationProperties,
  publishBodySchema,
  refusals,
  refusalsOnOne,
  refusalsOnWrite,
  requiredText,
  richInputSchema,
  richOutputSchema,
  slugSchema,
  statusQuerySchema,
  trimTexts,
  withStatus,
  type WithId,
} from './content-schemas.js';
import { pageQueryProperties, pageWindow, type PageQuery } from './pagination.js';

const MAX_LINKS = 20;
const MAX_SEARCH_LENGTH = 100;

const idList = (description: string) =>
  ({ type: 'array', maxItems: MAX_LINKS, items: { type: 'string', maxLength: MAX_ID_LENGTH }, description }) as const;

const inputProperties = {
  title: requiredText(200),
  slug: slugSchema,
  lead: { ...optionalText(500), description: 'Shown under the title and on its card' },
  body: richInputSchema,
  coverImageId: { ...mediaIdSchema, description: 'An image of the library, for its card and its page' },
  actionIds: idList('Its categories: actions'),
  schoolIds: idList('The schools it concerns'),
} as const;

const linkSchema = (nameField: 'name' | 'shortName') =>
  ({
    type: 'array',
    items: {
      type: 'object',
      required: ['id', nameField, 'slug'],
      additionalProperties: false,
      properties: { id: { type: 'string' }, [nameField]: { type: 'string' }, slug: { type: 'string' } },
    },
  }) as const;

const summaryProperties = {
  id: { type: 'string' },
  title: { type: 'string' },
  slug: { type: 'string' },
  lead: { type: ['string', 'null'] },
  coverImageId: { type: ['string', 'null'] },
  actions: linkSchema('name'),
  schools: linkSchema('shortName'),
  ...publicationProperties,
} as const;

const summarySchema = {
  type: 'object',
  required: Object.keys(summaryProperties),
  additionalProperties: false,
  properties: summaryProperties,
} as const;

const newsSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'body'],
  additionalProperties: false,
  properties: { ...summaryProperties, body: richOutputSchema },
} as const;

const countsSchema = {
  type: 'object',
  required: ['ALL', 'DRAFT', 'SCHEDULED', 'PUBLISHED'],
  additionalProperties: false,
  properties: {
    ALL: { type: 'integer' },
    DRAFT: { type: 'integer' },
    SCHEDULED: { type: 'integer' },
    PUBLISHED: { type: 'integer' },
  },
  description: 'By status, within the other filters',
} as const;

type NewsBody = Partial<Omit<NewsInput, 'body'>> & { body?: unknown };

function toInput<Body extends NewsBody>(body: Body) {
  const { body: content, ...fields } = trimTexts(body);
  return { ...fields, ...(content !== undefined && { body: richInput(content) }) };
}

const present = (news: NewsRecord) => withStatus(news);

type ListQuery = PageQuery & { status?: PublicationStatus; action?: string; search?: string };

export async function newsRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: ListQuery }>(
    '/',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'List news, drafts first, then the latest published',
        tags: ['news'],
        querystring: {
          type: 'object',
          properties: {
            status: { ...statusQuerySchema, description: 'Only the news in this status' },
            action: { type: 'string', maxLength: MAX_ID_LENGTH, description: 'Only the news of this action' },
            search: { type: 'string', maxLength: MAX_SEARCH_LENGTH, description: 'In the title' },
            ...pageQueryProperties,
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['items', 'total', 'page', 'pageSize', 'counts'],
            additionalProperties: false,
            properties: {
              items: { type: 'array', items: summarySchema },
              total: { type: 'integer' },
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
              counts: countsSchema,
            },
          },
          ...refusals,
        },
      },
    },
    async (request) => {
      const { status, action, search, page, pageSize } = request.query;
      const term = search?.trim();
      const filters: Prisma.NewsWhereInput = {
        ...(action && { actions: { some: { id: action } } }),
        ...(term && { title: { contains: term, mode: 'insensitive' } }),
      };
      const now = new Date();
      const where = { ...filters, ...(status && whereStatus(status, now)) };
      const countOf = (only: PublicationStatus) => app.db.news.count({ where: { ...filters, ...whereStatus(only, now) } });
      const [items, total, all, drafts, scheduled, published] = await Promise.all([
        app.db.news.findMany({
          where,
          omit: { body: true },
          include: NEWS_INCLUDE,
          orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { updatedAt: 'desc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.news.count({ where }),
        app.db.news.count({ where: filters }),
        countOf('DRAFT'),
        countOf('SCHEDULED'),
        countOf('PUBLISHED'),
      ]);
      return {
        items: items.map(withStatus),
        total,
        page,
        pageSize,
        counts: { ALL: all, DRAFT: drafts, SCHEDULED: scheduled, PUBLISHED: published },
      };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'Read a news item',
        tags: ['news'],
        params: idParamsSchema,
        response: { 200: newsSchema, ...refusalsOnOne },
      },
    },
    async (request) => {
      const news = await app.db.news.findUnique({ where: { id: request.params.id }, include: NEWS_INCLUDE });
      if (!news) throw new ApiError(404, 'not_found', 'News item not found');
      return present(news);
    },
  );

  app.post<{ Body: NewsBody & Pick<NewsInput, 'title' | 'slug'> }>(
    '/',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Create a draft news item',
        tags: ['news'],
        body: {
          type: 'object',
          required: ['title', 'slug'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: newsSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const news = await createNews(app.db, authorOf(request), toInput(request.body));
      return reply.code(201).send(present(news));
    },
  );

  app.patch<WithId & { Body: NewsBody }>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Change a news item',
        tags: ['news'],
        params: idParamsSchema,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: inputProperties },
        response: { 200: newsSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await updateNews(app.db, authorOf(request), request.params.id, toInput(request.body))),
  );

  app.post<WithId & { Body: { publishedAt?: string } | null }>(
    '/:id/publish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Publish a news item now, at a past date, or schedule it',
        description: 'Refused with missing_alt_text while it shows an image without alt text, and with missing_transcript while it plays a recording without transcript',
        tags: ['news'],
        params: idParamsSchema,
        body: publishBodySchema,
        response: { 200: newsSchema, ...refusalsOnWrite },
      },
    },
    async (request) => {
      const date = request.body?.publishedAt;
      return present(
        await publishNews(app.db, authorOf(request), request.params.id, date ? new Date(date) : undefined),
      );
    },
  );

  app.post<WithId>(
    '/:id/unpublish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Take a news item back to draft',
        tags: ['news'],
        params: idParamsSchema,
        response: { 200: newsSchema, ...refusalsOnWrite },
      },
    },
    async (request) => present(await unpublishNews(app.db, authorOf(request), request.params.id)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Delete a news item. Its files are freed',
        tags: ['news'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deleteNews(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
