import type { FastifyInstance, FastifyRequest } from 'fastify';
import { authorOf, isMigration } from '../auth/access.js';
import {
  EVENT_INCLUDE,
  createEvent,
  deleteEvent,
  publishEvent,
  schoolYearOf,
  shownDates,
  unpublishEvent,
  updateEvent,
  whereWhen,
  type EventInput,
  type EventReach,
  type EventRecord,
} from '../content/events.js';
import { richInput, whereStatus, type PublicationStatus } from '../content/publication.js';
import { ApiError } from '../errors.js';
import type { EventVisibility, Prisma } from '../generated/prisma/client.js';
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

const TYPES = ['GENERAL_MEETING', 'MEETING', 'CAREERS_FORUM', 'CLOTHES_SALE', 'OTHER'] as const;
const VISIBILITIES = ['PUBLIC', 'INTERNAL'] as const;

const dateInput = {
  type: 'string',
  maxLength: 40,
  description: 'A day like 2027-03-14 for an all-day event, a date and time with its offset otherwise',
} as const;

const inputProperties = {
  title: requiredText(200),
  slug: slugSchema,
  allDay: { type: 'boolean' },
  startsAt: dateInput,
  endsAt: { ...dateInput, type: ['string', 'null'], description: `${dateInput.description}. All day: the last day` },
  type: { type: 'string', enum: TYPES },
  placeId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH },
  actionId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH, description: 'Its category' },
  body: richInputSchema,
  imageId: { ...mediaIdSchema, description: 'An image of the library' },
  visibility: {
    type: 'string',
    enum: VISIBILITIES,
    description: 'INTERNAL: in the back-office only, never shown to a program',
  },
  statusNote: { ...optionalText(120), description: 'Like « créneaux complets »' },
  externalUrl: { type: ['string', 'null'], format: 'uri', pattern: '^https://', maxLength: 500 },
} as const;

const summaryProperties = {
  id: { type: 'string' },
  title: { type: 'string' },
  slug: { type: 'string' },
  allDay: { type: 'boolean' },
  startsAt: { type: 'string', description: 'A day when all day, an instant otherwise' },
  endsAt: { type: ['string', 'null'], description: 'The last day when all day, an instant otherwise' },
  schoolYear: { type: 'string', description: 'Like 2026-2027, by its start in Paris' },
  type: { type: 'string', enum: TYPES },
  place: {
    type: ['object', 'null'],
    required: ['id', 'name', 'postalAddress'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, name: { type: 'string' }, postalAddress: { type: 'string' } },
  },
  action: {
    type: ['object', 'null'],
    required: ['id', 'name', 'slug'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, name: { type: 'string' }, slug: { type: 'string' } },
  },
  imageId: { type: ['string', 'null'] },
  visibility: { type: 'string', enum: VISIBILITIES },
  statusNote: { type: ['string', 'null'] },
  externalUrl: { type: ['string', 'null'] },
  ...publicationProperties,
} as const;

const summarySchema = {
  type: 'object',
  required: Object.keys(summaryProperties),
  additionalProperties: false,
  properties: summaryProperties,
} as const;

const eventSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'body'],
  additionalProperties: false,
  properties: { ...summaryProperties, body: richOutputSchema },
} as const;

type EventBody = Partial<Omit<EventInput, 'body'>> & { body?: unknown };

function toInput<Body extends EventBody>(body: Body) {
  const { body: content, ...fields } = trimTexts(body);
  return { ...fields, ...(content !== undefined && { body: richInput(content) }) };
}

function present(event: Omit<EventRecord, 'body'> & { body?: unknown }) {
  return { ...withStatus(event), ...shownDates(event), schoolYear: schoolYearOf(event.startsAt) };
}

/** Programs see public events only, whatever their scopes, except a migration. */
const reachOf = (request: FastifyRequest): EventReach => ({ publicOnly: Boolean(request.apiToken) && !isMigration(request) });

type ListQuery = PageQuery & {
  when: 'upcoming' | 'past';
  action?: string;
  visibility?: EventVisibility;
  status?: PublicationStatus;
};

export async function eventRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: ListQuery }>(
    '/',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'List upcoming events, soonest first, or past ones, latest first',
        description: 'An event is upcoming until it is over. Programs see public events only',
        tags: ['events'],
        querystring: {
          type: 'object',
          properties: {
            when: { type: 'string', enum: ['upcoming', 'past'], default: 'upcoming' },
            action: { type: 'string', maxLength: MAX_ID_LENGTH, description: 'Only the events of this action' },
            visibility: { type: 'string', enum: VISIBILITIES },
            status: { ...statusQuerySchema, description: 'Only the events in this status' },
            ...pageQueryProperties,
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['items', 'total', 'page', 'pageSize'],
            additionalProperties: false,
            properties: {
              items: { type: 'array', items: summarySchema },
              total: { type: 'integer' },
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
            },
          },
          ...refusals,
        },
      },
    },
    async (request) => {
      const { when, action, visibility, status, page, pageSize } = request.query;
      const now = new Date();
      const where: Prisma.EventWhereInput = {
        AND: [
          whereWhen(when, now),
          reachOf(request).publicOnly ? { visibility: 'PUBLIC' } : visibility ? { visibility } : {},
          action ? { actionId: action } : {},
          status ? whereStatus(status, now) : {},
        ],
      };
      const order = when === 'upcoming' ? 'asc' : 'desc';
      const [items, total] = await Promise.all([
        app.db.event.findMany({
          where,
          omit: { body: true },
          include: EVENT_INCLUDE,
          orderBy: [{ startsAt: order }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.event.count({ where }),
      ]);
      return { items: items.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'Read an event',
        tags: ['events'],
        params: idParamsSchema,
        response: { 200: eventSchema, ...refusalsOnOne },
      },
    },
    async (request) => {
      const event = await app.db.event.findUnique({ where: { id: request.params.id }, include: EVENT_INCLUDE });
      if (!event || (reachOf(request).publicOnly && event.visibility !== 'PUBLIC')) {
        throw new ApiError(404, 'not_found', 'Event not found');
      }
      return present(event);
    },
  );

  app.post<{ Body: EventBody & Pick<EventInput, 'title' | 'slug' | 'type' | 'startsAt'> }>(
    '/',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Create a draft event',
        tags: ['events'],
        body: {
          type: 'object',
          required: ['title', 'slug', 'type', 'startsAt'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: eventSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const event = await createEvent(app.db, authorOf(request), toInput(request.body), reachOf(request));
      return reply.code(201).send(present(event));
    },
  );

  app.patch<WithId & { Body: EventBody }>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Change an event',
        description: 'Changing allDay takes its dates again, in the new form',
        tags: ['events'],
        params: idParamsSchema,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: inputProperties },
        response: { 200: eventSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(
        await updateEvent(app.db, authorOf(request), request.params.id, toInput(request.body), reachOf(request)),
      ),
  );

  app.post<WithId & { Body: { publishedAt?: string } | null }>(
    '/:id/publish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Publish an event now, or schedule it',
        description: 'Refused with missing_alt_text while it shows an image without alt text, and with missing_transcript while it plays a recording without transcript',
        tags: ['events'],
        params: idParamsSchema,
        body: publishBodySchema,
        response: { 200: eventSchema, ...refusalsOnWrite },
      },
    },
    async (request) => {
      const date = request.body?.publishedAt;
      return present(
        await publishEvent(
          app.db,
          authorOf(request),
          request.params.id,
          reachOf(request),
          date ? new Date(date) : undefined,
        ),
      );
    },
  );

  app.post<WithId>(
    '/:id/unpublish',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Take an event back to draft',
        tags: ['events'],
        params: idParamsSchema,
        response: { 200: eventSchema, ...refusalsOnWrite },
      },
    },
    async (request) =>
      present(await unpublishEvent(app.db, authorOf(request), request.params.id, reachOf(request))),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Delete an event. Its files are freed',
        tags: ['events'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deleteEvent(app.db, authorOf(request), request.params.id, reachOf(request));
      return reply.code(204).send();
    },
  );
}
