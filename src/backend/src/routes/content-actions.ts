import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  ACTION_INCLUDE,
  MAX_KEY_FIGURES,
  createAction,
  deleteAction,
  moveAction,
  publishAction,
  unpublishAction,
  updateAction,
  type ActionInput,
  type ActionRecord,
} from '../content/actions.js';
import { richInput, whereStatus, type PublicationStatus } from '../content/publication.js';
import { ApiError } from '../errors.js';
import {
  CONTENT_READ,
  CONTENT_WRITE,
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

const MAX_CONTACT_EMAILS = 10;

const keyFigureSchema = {
  type: 'object',
  required: ['value', 'label'],
  additionalProperties: false,
  properties: {
    value: { ...requiredText(20), description: 'Like "1 200"' },
    label: requiredText(60),
    subLabel: optionalText(80),
  },
} as const;

const inputProperties = {
  name: requiredText(120),
  slug: slugSchema,
  summary: { ...requiredText(300), description: 'One sentence, for its card' },
  imageId: { ...mediaIdSchema, description: 'An image of the library, for its card and its page' },
  body: richInputSchema,
  keyFigures: { type: 'array', maxItems: MAX_KEY_FIGURES, items: keyFigureSchema },
  contactEmails: {
    type: 'array',
    maxItems: MAX_CONTACT_EMAILS,
    items: { type: 'string', format: 'email', maxLength: 254 },
  },
} as const;

const summaryProperties = {
  id: { type: 'string' },
  name: { type: 'string' },
  slug: { type: 'string' },
  summary: { type: 'string' },
  imageId: { type: ['string', 'null'] },
  position: { type: 'integer' },
  ...publicationProperties,
} as const;

const actionSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'body', 'keyFigures', 'contactEmails'],
  additionalProperties: false,
  properties: {
    ...summaryProperties,
    body: richOutputSchema,
    keyFigures: { type: 'array', items: keyFigureSchema },
    contactEmails: { type: 'array', items: { type: 'string' } },
  },
} as const;

const summarySchema = {
  type: 'object',
  required: Object.keys(summaryProperties),
  additionalProperties: false,
  properties: summaryProperties,
} as const;

type ActionBody = Partial<Omit<ActionInput, 'body'>> & { body?: unknown };

function toInput<Body extends ActionBody>(body: Body) {
  const { body: content, ...fields } = trimTexts(body);
  return { ...fields, ...(content !== undefined && { body: richInput(content) }) };
}

const present = (action: ActionRecord) => withStatus(action);

export async function contentActionRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { status?: PublicationStatus } }>(
    '/',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'List actions in their order',
        tags: ['actions'],
        querystring: {
          type: 'object',
          properties: { status: { ...statusQuerySchema, description: 'Only the actions in this status' } },
        },
        response: {
          200: {
            type: 'object',
            required: ['items'],
            additionalProperties: false,
            properties: { items: { type: 'array', items: summarySchema } },
          },
          ...refusals,
        },
      },
    },
    async (request) => {
      const { status } = request.query;
      const actions = await app.db.contentAction.findMany({
        where: status ? whereStatus(status) : {},
        omit: { body: true },
        include: ACTION_INCLUDE,
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      });
      return { items: actions.map(withStatus) };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'Read an action',
        tags: ['actions'],
        params: idParamsSchema,
        response: { 200: actionSchema, ...refusalsOnOne },
      },
    },
    async (request) => {
      const action = await app.db.contentAction.findUnique({
        where: { id: request.params.id },
        include: ACTION_INCLUDE,
      });
      if (!action) throw new ApiError(404, 'not_found', 'Action not found');
      return present(action);
    },
  );

  app.post<{ Body: ActionBody & Pick<ActionInput, 'name' | 'slug' | 'summary'> }>(
    '/',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Create a draft action, last in the order',
        tags: ['actions'],
        body: {
          type: 'object',
          required: ['name', 'slug', 'summary'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: actionSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const action = await createAction(app.db, authorOf(request), toInput(request.body));
      return reply.code(201).send(present(action));
    },
  );

  app.patch<WithId & { Body: ActionBody }>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Change an action',
        tags: ['actions'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 200: actionSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await updateAction(app.db, authorOf(request), request.params.id, toInput(request.body))),
  );

  app.post<WithId & { Body: { direction: 'up' | 'down' } }>(
    '/:id/move',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Move an action by one place',
        tags: ['actions'],
        params: idParamsSchema,
        body: moveBodySchema,
        response: { 200: actionSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await moveAction(app.db, authorOf(request), request.params.id, request.body.direction)),
  );

  app.post<WithId & { Body: { publishedAt?: string } | null }>(
    '/:id/publish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Publish an action now, or schedule it',
        description: 'Refused with missing_alt_text while it shows an image without alt text',
        tags: ['actions'],
        params: idParamsSchema,
        body: publishBodySchema,
        response: { 200: actionSchema, ...refusalsOnWrite },
      },
    },
    async (request) => {
      const date = request.body?.publishedAt;
      return present(
        await publishAction(app.db, authorOf(request), request.params.id, date ? new Date(date) : undefined),
      );
    },
  );

  app.post<WithId>(
    '/:id/unpublish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Take an action back to draft',
        tags: ['actions'],
        params: idParamsSchema,
        response: { 200: actionSchema, ...refusalsOnWrite },
      },
    },
    async (request) => present(await unpublishAction(app.db, authorOf(request), request.params.id)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Delete an action. Its files are freed',
        tags: ['actions'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deleteAction(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
