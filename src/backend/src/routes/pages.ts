import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  PAGE_INCLUDE,
  createPage,
  deletePage,
  inTreeOrder,
  movePage,
  pathsOf,
  publishPage,
  unpublishPage,
  updatePage,
  type PageInput,
  type PageRecord,
} from '../content/pages.js';
import { richInput, statusOf, type PublicationStatus } from '../content/publication.js';
import { ApiError } from '../errors.js';
import {
  CONTENT_READ,
  CONTENT_WRITE,
  MAX_ID_LENGTH,
  idParamsSchema,
  mediaIdSchema,
  moveBodySchema,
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

const inputProperties = {
  title: requiredText(160),
  slug: slugSchema,
  parentId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH, description: 'Null for a top page' },
  lead: optionalText(600),
  body: richInputSchema,
  seoDescription: { ...optionalText(300), description: 'For search engines and sharing' },
  shareImageId: { ...mediaIdSchema, description: 'An image of the library, shown when shared' },
} as const;

const summaryProperties = {
  id: { type: 'string' },
  title: { type: 'string' },
  slug: { type: 'string' },
  path: { type: 'string', description: 'The slugs of its ancestors and its own' },
  parentId: { type: ['string', 'null'] },
  position: { type: 'integer' },
  ...publicationProperties,
} as const;

const pageSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'lead', 'body', 'seoDescription', 'shareImageId'],
  additionalProperties: false,
  properties: {
    ...summaryProperties,
    lead: { type: ['string', 'null'] },
    body: richOutputSchema,
    seoDescription: { type: ['string', 'null'] },
    shareImageId: { type: ['string', 'null'] },
  },
} as const;

const listItemSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'depth'],
  additionalProperties: false,
  properties: { ...summaryProperties, depth: { type: 'integer', description: '0 for a top page' } },
} as const;

type PageBody = Partial<Omit<PageInput, 'body'>> & { body?: unknown };

function toInput<Body extends PageBody>(body: Body) {
  const { body: content, ...fields } = trimTexts(body);
  return { ...fields, ...(content !== undefined && { body: richInput(content) }) };
}

export async function pageRoutes(app: FastifyInstance): Promise<void> {
  const present = async (page: PageRecord) => ({
    ...withStatus(page),
    path: (await pathsOf(app.db)).get(page.id) ?? `/${page.slug}`,
  });

  app.get<{ Querystring: { status?: PublicationStatus } }>(
    '/',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'List pages in the order of their tree',
        tags: ['pages'],
        querystring: {
          type: 'object',
          properties: { status: { ...statusQuerySchema, description: 'Only the pages in this status' } },
        },
        response: {
          200: {
            type: 'object',
            required: ['items'],
            additionalProperties: false,
            properties: { items: { type: 'array', items: listItemSchema } },
          },
          ...refusals,
        },
      },
    },
    async (request) => {
      const [pages, paths] = await Promise.all([
        app.db.page.findMany({ omit: { body: true }, include: PAGE_INCLUDE }),
        pathsOf(app.db),
      ]);
      const now = new Date();
      const { status } = request.query;
      // In the order of the whole tree, then filtered: a page keeps its depth.
      const items = inTreeOrder(pages)
        .map((page) => ({ ...page, status: statusOf(page, now), path: paths.get(page.id) ?? '' }))
        .filter((page) => !status || page.status === status);
      return { items };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'Read a page',
        tags: ['pages'],
        params: idParamsSchema,
        response: { 200: pageSchema, ...refusalsOnOne },
      },
    },
    async (request) => {
      const page = await app.db.page.findUnique({ where: { id: request.params.id }, include: PAGE_INCLUDE });
      if (!page) throw new ApiError(404, 'not_found', 'Page not found');
      return present(page);
    },
  );

  app.post<{ Body: PageBody & Pick<PageInput, 'title' | 'slug'> }>(
    '/',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Create a draft page, last among its sisters',
        tags: ['pages'],
        body: {
          type: 'object',
          required: ['title', 'slug'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: pageSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const page = await createPage(app.db, authorOf(request), toInput(request.body));
      return reply.code(201).send(await present(page));
    },
  );

  app.patch<WithId & { Body: PageBody }>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Change a page. A new parent puts it last among its new sisters',
        tags: ['pages'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 200: pageSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await updatePage(app.db, authorOf(request), request.params.id, toInput(request.body))),
  );

  app.post<WithId & { Body: { direction: 'up' | 'down' } }>(
    '/:id/move',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Move a page by one place among its sisters',
        tags: ['pages'],
        params: idParamsSchema,
        body: moveBodySchema,
        response: { 200: pageSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await movePage(app.db, authorOf(request), request.params.id, request.body.direction)),
  );

  app.post<WithId & { Body: { publishedAt?: string } | null }>(
    '/:id/publish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Publish a page now, or schedule it',
        description: 'Refused with missing_alt_text while it shows an image without alt text, and with missing_transcript while it plays a recording without transcript',
        tags: ['pages'],
        params: idParamsSchema,
        body: publishBodySchema,
        response: { 200: pageSchema, ...refusalsOnWrite },
      },
    },
    async (request) => {
      const date = request.body?.publishedAt;
      return present(
        await publishPage(app.db, authorOf(request), request.params.id, date ? new Date(date) : undefined),
      );
    },
  );

  app.post<WithId>(
    '/:id/unpublish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Take a page back to draft',
        tags: ['pages'],
        params: idParamsSchema,
        response: { 200: pageSchema, ...refusalsOnWrite },
      },
    },
    async (request) => present(await unpublishPage(app.db, authorOf(request), request.params.id)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Delete a page that has no children',
        tags: ['pages'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deletePage(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
