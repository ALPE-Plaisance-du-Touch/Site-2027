import type { FastifyInstance, FastifyReply } from 'fastify';
import type { AppConfig } from '../config.js';
import { calendar, type CalendarEvent } from '../content/icalendar.js';
import {
  actionItem,
  actionList,
  agendaFeed,
  calendarEvent,
  eventItem,
  eventList,
  membership,
  newsItem,
  newsList,
  pageAt,
  pageTree,
  publicSettings,
  redirectList,
  schoolItem,
  schoolList,
  sitemapEntries,
  team,
} from '../content/public.js';
import type { SchoolType } from '../generated/prisma/client.js';
import { keyFigureSchema, richOutputSchema, slugSchema } from './content-schemas.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageWindow, type PageQuery } from './pagination.js';

/**
 * What the public site reads, open to everyone and read only. What it may show is decided in
 * content/public.ts; no scope: programs read through the editor routes.
 */
const EVERYONE = { access: 'public' } as const;
const TAGS = ['public'];

const MAX_PATH_LENGTH = 500;

const text = { type: 'string' } as const;
const optional = { type: ['string', 'null'] } as const;
const date = { type: 'string', format: 'date-time' } as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties, nullable = false) =>
  ({
    type: nullable ? ['object', 'null'] : 'object',
    required: Object.keys(properties),
    additionalProperties: false,
    properties,
  }) as const;

export const fileSchema = objectOf({
  id: text,
  kind: { type: 'string', enum: ['IMAGE', 'DOCUMENT', 'AUDIO'] },
  fileName: { ...optional, description: 'The name it is downloaded under; null for an image' },
  contentType: text,
  size: { type: 'integer', description: 'In bytes' },
  width: { type: ['integer', 'null'] },
  height: { type: ['integer', 'null'] },
  altText: { ...optional, description: 'Empty where the content marks the image decorative' },
  transcript: { ...optional, description: 'What a recording says' },
  caption: optional,
  credit: optional,
  versions: {
    type: 'array',
    description: 'Smaller WebP copies, at /api/media/{id}/{width}',
    items: objectOf({ width: { type: 'integer' }, height: { type: 'integer' } }),
  },
});

const filesSchema = {
  type: 'object',
  additionalProperties: fileSchema,
  description: 'The files of the library it shows, by identifier',
} as const;

const actionLink = objectOf({ name: text, slug: text }, true);
const schoolLink = objectOf({ shortName: text, slug: text });

const newsSummary = objectOf({
  id: text,
  title: text,
  slug: text,
  lead: optional,
  coverImageId: optional,
  publishedAt: date,
  actions: { type: 'array', items: objectOf({ name: text, slug: text }) },
  schools: { type: 'array', items: schoolLink },
});

const eventSummary = objectOf({
  id: text,
  title: text,
  slug: text,
  allDay: { type: 'boolean' },
  startsAt: { ...text, description: 'A day (YYYY-MM-DD) when all day, an instant otherwise' },
  endsAt: { ...optional, description: 'Its last day when all day, its end otherwise' },
  type: { type: 'string', enum: ['GENERAL_MEETING', 'MEETING', 'CAREERS_FORUM', 'CLOTHES_SALE', 'OTHER'] },
  statusNote: optional,
  imageId: optional,
  place: objectOf({ name: text, postalAddress: text }, true),
  action: actionLink,
});

const actionSummary = objectOf({ id: text, name: text, slug: text, summary: text, imageId: optional });

const schoolType = { type: 'string', enum: ['NURSERY', 'ELEMENTARY', 'PRIMARY', 'MIDDLE', 'HIGH'] } as const;
const schoolSummary = objectOf({
  id: text,
  shortName: text,
  fullName: text,
  slug: text,
  type: schoolType,
  town: text,
  photoId: optional,
});

const listOf = (item: object) => objectOf({ items: { type: 'array', items: item }, files: filesSchema });

const pagedListOf = (item: object) =>
  objectOf({
    items: { type: 'array', items: item },
    total: { type: 'integer' },
    page: { type: 'integer' },
    pageSize: { type: 'integer' },
    files: filesSchema,
  });

const answers = (schema: object) => ({ 200: schema, 404: errorResponseSchema });
const slugParams = objectOf({ slug: { type: 'string', maxLength: 120 } });
const slugFilter = (description: string) => ({ ...slugSchema, description });

type BySlug = { Params: { slug: string } };

const member = objectOf({
  id: text,
  function: text,
  body: { type: 'string', enum: ['BUREAU', 'BOARD'] },
  functionEmail: { ...optional, description: 'The association’s address for this function' },
  name: { ...optional, description: 'Only with the consent given for this mandate' },
  photoId: { ...optional, description: 'Only with the consent given for this mandate' },
  school: objectOf({ shortName: text, slug: text }, true),
});

const CALENDAR_NAME = 'Agenda ALPE Plaisance du Touch';
const calendarAnswer = {
  200: { description: 'An iCalendar file (RFC 5545)', content: { 'text/calendar': { schema: { type: 'string' } } } },
} as const;

function sendCalendar(reply: FastifyReply, events: CalendarEvent[], siteUrl: string, download?: string) {
  void reply
    .header('content-type', 'text/calendar; charset=utf-8')
    // As the site caches its own reads: a calendar asks again every few hours anyway.
    .header('cache-control', 'public, max-age=300');
  if (download) void reply.header('content-disposition', `attachment; filename="${download}.ics"`);
  return reply.send(calendar(events, { siteUrl, name: CALENDAR_NAME }));
}

export async function publicRoutes(app: FastifyInstance, { config }: { config: AppConfig }): Promise<void> {
  app.get(
    '/pages/tree',
    {
      config: EVERYONE,
      schema: {
        summary: 'The published pages, in the order of the tree',
        tags: TAGS,
        response: {
          200: objectOf({
            items: { type: 'array', items: objectOf({ id: text, title: text, path: text, depth: { type: 'integer' } }) },
          }),
        },
      },
    },
    async () => ({ items: await pageTree(app.db) }),
  );

  app.get<{ Querystring: { path: string } }>(
    '/pages',
    {
      config: EVERYONE,
      schema: {
        summary: 'One published page by its full address',
        tags: TAGS,
        querystring: objectOf({
          path: {
            type: 'string',
            maxLength: MAX_PATH_LENGTH,
            pattern: '^(/[a-z0-9]+(-[a-z0-9]+)*)+$',
            description: 'Like /association/informations-pratiques',
          },
        }),
        response: {
          ...answers(
            objectOf({
              id: text,
              title: text,
              path: text,
              lead: optional,
              body: richOutputSchema,
              seoDescription: optional,
              shareImageId: optional,
              publishedAt: date,
              updatedAt: date,
              breadcrumb: { type: 'array', items: objectOf({ title: text, path: text }) },
              children: { type: 'array', items: objectOf({ title: text, path: text, lead: optional }) },
              files: filesSchema,
            }),
          ),
          400: errorResponseSchema,
        },
      },
    },
    (request) => pageAt(app.db, request.query.path),
  );

  app.get(
    '/actions',
    {
      config: EVERYONE,
      schema: { summary: 'The published actions, in their order', tags: TAGS, response: { 200: listOf(actionSummary) } },
    },
    () => actionList(app.db),
  );

  app.get<BySlug>(
    '/actions/:slug',
    {
      config: EVERYONE,
      schema: {
        summary: 'A published action, with its next public events and its latest news',
        tags: TAGS,
        params: slugParams,
        response: answers(
          objectOf({
            ...actionSummary.properties,
            body: richOutputSchema,
            keyFigures: {
              type: 'array',
              items: {
                type: 'object',
                required: ['value', 'label'],
                additionalProperties: false,
                properties: { value: text, label: text, subLabel: optional },
              },
            },
            nextEvents: { type: 'array', items: eventSummary },
            latestNews: { type: 'array', items: newsSummary },
            files: filesSchema,
          }),
        ),
      },
    },
    (request) => actionItem(app.db, request.params.slug),
  );

  app.get<{ Querystring: PageQuery & { action?: string; school?: string } }>(
    '/news',
    {
      config: EVERYONE,
      schema: {
        summary: 'The published news, latest first',
        tags: TAGS,
        querystring: {
          type: 'object',
          properties: {
            action: slugFilter('Only the news of this action'),
            school: slugFilter('Only the news about this school'),
            ...pageQueryProperties,
          },
        },
        response: { 200: pagedListOf(newsSummary), 400: errorResponseSchema },
      },
    },
    async (request) => {
      const { action, school, ...page } = request.query;
      const { skip, take } = pageWindow(page);
      return { ...(await newsList(app.db, { action, school }, skip, take)), ...page };
    },
  );

  app.get<BySlug>(
    '/news/:slug',
    {
      config: EVERYONE,
      schema: {
        summary: 'A published news item',
        tags: TAGS,
        params: slugParams,
        response: answers(
          objectOf({ ...newsSummary.properties, body: richOutputSchema, files: filesSchema }),
        ),
      },
    },
    (request) => newsItem(app.db, request.params.slug),
  );

  app.get<{ Querystring: PageQuery & { when: 'upcoming' | 'past'; action?: string } }>(
    '/events',
    {
      config: EVERYONE,
      schema: {
        summary: 'The public events: upcoming soonest first, or past latest first',
        tags: TAGS,
        querystring: {
          type: 'object',
          properties: {
            when: { type: 'string', enum: ['upcoming', 'past'], default: 'upcoming' },
            action: slugFilter('Only the events of this action'),
            ...pageQueryProperties,
          },
        },
        response: { 200: pagedListOf(eventSummary), 400: errorResponseSchema },
      },
    },
    async (request) => {
      const { when, action, ...page } = request.query;
      const { skip, take } = pageWindow(page);
      return { ...(await eventList(app.db, { when, action }, skip, take)), ...page };
    },
  );

  app.get<BySlug>(
    '/events/:slug',
    {
      config: EVERYONE,
      schema: {
        summary: 'A public event',
        tags: TAGS,
        params: slugParams,
        response: answers(
          objectOf({
            ...eventSummary.properties,
            body: richOutputSchema,
            externalUrl: optional,
            files: filesSchema,
          }),
        ),
      },
    },
    (request) => eventItem(app.db, request.params.slug),
  );

  app.get(
    '/agenda.ics',
    {
      config: EVERYONE,
      schema: {
        summary: 'The public events not over yet, as an iCalendar feed to subscribe to',
        response: calendarAnswer,
      },
    },
    async (_request, reply) => sendCalendar(reply, await agendaFeed(app.db), config.PUBLIC_SITE_URL),
  );

  app.get<BySlug>(
    '/events/:slug/ics',
    {
      config: EVERYONE,
      schema: {
        summary: 'A public event, as an iCalendar file to add to a calendar',
        params: slugParams,
        response: { ...calendarAnswer, 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const event = await calendarEvent(app.db, request.params.slug);
      return sendCalendar(reply, [event], config.PUBLIC_SITE_URL, event.slug);
    },
  );

  app.get<{ Querystring: { type?: SchoolType } }>(
    '/schools',
    {
      config: EVERYONE,
      schema: {
        summary: 'The active schools, by type then name',
        tags: TAGS,
        querystring: {
          type: 'object',
          properties: { type: { ...schoolType, description: 'A primary school is listed as both nursery and elementary' } },
        },
        response: { 200: listOf(schoolSummary), 400: errorResponseSchema },
      },
    },
    (request) => schoolList(app.db, request.query.type),
  );

  app.get<BySlug>(
    '/schools/:slug',
    {
      config: EVERYONE,
      schema: {
        summary: 'An active school, with its latest news',
        tags: TAGS,
        params: slugParams,
        response: answers(
          objectOf({
            ...schoolSummary.properties,
            postalAddress: optional,
            phone: optional,
            email: optional,
            website: optional,
            headName: optional,
            hours: optional,
            size: optional,
            information: { ...richOutputSchema, type: ['object', 'null'] },
            attachedTo: objectOf({ shortName: text, slug: text }, true),
            attached: { type: 'array', items: schoolLink },
            representatives: {
              type: 'array',
              description: 'Its ALPE representatives this year, as its list chose to show them: often nobody',
              items: objectOf({
                name: text,
                isHeadOfList: { type: 'boolean' },
                result: { type: ['string', 'null'], enum: ['TITULAR', 'SUBSTITUTE', null] },
              }),
            },
            latestNews: { type: 'array', items: newsSummary },
            files: filesSchema,
          }),
        ),
      },
    },
    (request) => schoolItem(app.db, request.params.slug),
  );

  app.get(
    '/team',
    {
      config: EVERYONE,
      schema: {
        summary: 'The bureau and the board of the year in progress',
        tags: TAGS,
        response: {
          200: objectOf({
            schoolYear: text,
            bureau: { type: 'array', items: member },
            board: { type: 'array', items: member },
            files: filesSchema,
          }),
        },
      },
    },
    () => team(app.db),
  );

  app.get(
    '/sitemap',
    {
      config: EVERYONE,
      schema: {
        summary: 'Every content shown at an address of its own, with its last change, for search engines',
        response: {
          200: objectOf({
            entries: { type: 'array', items: objectOf({ path: text, updatedAt: date }) },
          }),
        },
      },
    },
    async () => ({ entries: await sitemapEntries(app.db) }),
  );

  app.get(
    '/membership',
    {
      config: EVERYONE,
      schema: {
        summary: 'The year a family joins today, until 30 June the current one, from 1 July the next',
        tags: TAGS,
        response: {
          200: objectOf({
            schoolYear: text,
            firstYear: { type: 'integer' },
            feeCents: { type: ['integer', 'null'], description: 'Null until decided' },
            helloAssoFormSlug: { type: ['string', 'null'], description: 'Null until decided' },
          }),
        },
      },
    },
    () => membership(app.db),
  );

  app.get(
    '/settings',
    {
      config: EVERYONE,
      schema: {
        summary: 'What every page shows: the association in figures and its networks',
        tags: TAGS,
        response: {
          200: objectOf({
            keyFigures: { type: 'array', items: keyFigureSchema },
            facebookUrl: optional,
            instagramUrl: optional,
            linkedinUrl: optional,
            helloAssoOrganization: optional,
          }),
        },
      },
    },
    () => publicSettings(app.db),
  );

  app.get(
    '/redirects',
    {
      config: EVERYONE,
      schema: {
        summary: 'Every former address and where it leads',
        description: 'Sources are normalised: path only, decoded, lower case, without a final slash',
        tags: TAGS,
        response: {
          200: objectOf({
            items: {
              type: 'array',
              items: objectOf({ source: text, target: text, permanent: { type: 'boolean' } }),
            },
          }),
        },
      },
    },
    async () => ({ items: await redirectList(app.db) }),
  );
}
