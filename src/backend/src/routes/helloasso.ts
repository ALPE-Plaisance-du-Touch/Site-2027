import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import type { AppConfig } from '../config.js';
import { ApiError } from '../errors.js';
import type { NotificationResult, Prisma } from '../generated/prisma/client.js';
import { archiveNotification, processNotification, type HelloAssoServices } from '../helloasso/notifications.js';
import type { Background } from '../helloasso/queue.js';
import { RECONCILIATION, helloAssoCredentials, type Difference } from '../helloasso/reconciliation.js';
import { isRightSecret, notificationUrl, renewSecret, secretCreatedAt } from '../helloasso/secret.js';
import type { Mailer } from '../mail/mailer.js';
import { FAMILY_MANAGERS } from '../management/families.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const READ = { access: FAMILY_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: FAMILY_MANAGERS, scope: 'management:write' } as const;

const MAX_ID_LENGTH = 64;
const RESULTS = ['RECEIVED', 'PROCESSED', 'IGNORED', 'ERROR'] as const;
const RUNS_SHOWN = 5;
// HelloAsso sends a few notifications per order; a guess at the secret is slowed down as well.
const WEBHOOK_LIMIT = { max: 120, timeWindow: '1 minute' };

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const summaryProperties = {
  id: { type: 'string' },
  receivedAt: { type: 'string', format: 'date-time' },
  eventType: { type: ['string', 'null'] },
  result: { type: 'string', enum: RESULTS },
  message: { type: ['string', 'null'], description: 'Ours, in French: never a value of the notification' },
  processedAt: { type: ['string', 'null'], format: 'date-time' },
  memberships: {
    type: 'array',
    items: objectOf({ id: { type: 'string' }, family: objectOf({ id: { type: 'string' }, name: { type: 'string' } }) }),
  },
} as const;

const summarySchema = objectOf(summaryProperties);
const detailSchema = objectOf({
  ...summaryProperties,
  body: { description: 'As HelloAsso sent it', type: 'object', additionalProperties: true },
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });

const SUMMARY = {
  id: true,
  receivedAt: true,
  eventType: true,
  result: true,
  message: true,
  processedAt: true,
  memberships: { select: { id: true, family: { select: { id: true, name: true } } } },
} as const satisfies Prisma.HelloAssoNotificationSelect;

type Summary = Prisma.HelloAssoNotificationGetPayload<{ select: typeof SUMMARY }>;

const present = ({ receivedAt, processedAt, ...notification }: Summary) => ({
  ...notification,
  receivedAt: receivedAt.toISOString(),
  processedAt: processedAt?.toISOString() ?? null,
});

export async function helloAssoRoutes(
  app: FastifyInstance,
  { config, mailer, background }: { config: AppConfig; mailer: Mailer; background: Background },
): Promise<void> {
  const services = (log: HelloAssoServices['log']): HelloAssoServices => ({
    db: app.db,
    mailer,
    log,
    siteUrl: config.PUBLIC_SITE_URL,
  });

  async function readDetail(id: string) {
    const notification = await app.db.helloAssoNotification.findUnique({ where: { id }, select: { ...SUMMARY, body: true } });
    if (!notification) throw new ApiError(404, 'not_found', 'Notification not found');
    return { ...present(notification), body: notification.body };
  }

  app.post<{ Params: { secret: string } }>(
    '/notifications/:secret',
    {
      config: { access: 'public', isWebhook: true, rateLimit: WEBHOOK_LIMIT },
      schema: {
        summary: 'Receive a notification from HelloAsso',
        description:
          'The address given to HelloAsso, with its secret. Every notification is archived, answered at once, then processed: an Order or a Payment of a year’s membership form; anything else is kept and ignored.',
        tags: ['helloasso'],
        params: objectOf({ secret: { type: 'string', maxLength: MAX_ID_LENGTH } }),
        body: { type: 'object', additionalProperties: true },
        response: { 200: objectOf({ message: { type: 'string' } }), 401: errorResponseSchema },
      },
    },
    async (request, reply) => {
      if (!(await isRightSecret(app.db, request.params.secret))) {
        return reply.code(401).send({ error: 'unauthenticated', message: 'Unknown notification address' });
      }
      const id = await archiveNotification(app.db, request.body);
      background.run(() => processNotification(services(request.log), id));
      return { message: 'Notification received' };
    },
  );

  app.get<{ Querystring: PageQuery & { result?: NotificationResult } }>(
    '/notifications',
    {
      config: READ,
      schema: {
        summary: 'The notifications received from HelloAsso, newest first',
        tags: ['helloasso'],
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { result: { type: 'string', enum: RESULTS }, ...pageQueryProperties },
        },
        response: { 200: pageResponseSchema(summarySchema), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => {
      const { result, page, pageSize } = request.query;
      const where = result ? { result } : {};
      const [items, total] = await Promise.all([
        app.db.helloAssoNotification.findMany({
          where,
          orderBy: [{ receivedAt: 'desc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
          select: SUMMARY,
        }),
        app.db.helloAssoNotification.count({ where }),
      ]);
      return { items: items.map(present), total, page, pageSize };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/notifications/:id',
    {
      config: READ,
      schema: {
        summary: 'A notification, with its body as received',
        tags: ['helloasso'],
        params: idParams,
        response: { 200: detailSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) => readDetail(request.params.id),
  );

  app.post<{ Params: { id: string } }>(
    '/notifications/:id/replay',
    {
      config: WRITE,
      schema: {
        summary: 'Process a notification again',
        description: 'Processing twice gives the same families, memberships and statuses.',
        tags: ['helloasso'],
        params: idParams,
        response: { 200: detailSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      await readDetail(request.params.id);
      await processNotification(services(request.log), request.params.id);
      return readDetail(request.params.id);
    },
  );

  app.get(
    '/reconciliations',
    {
      config: READ,
      schema: {
        summary: 'The last weekly reconciliations with the HelloAsso API',
        description: '`isConfigured` is false while the API credentials are not set: the reconciliation is then skipped.',
        tags: ['helloasso'],
        response: {
          200: objectOf({
            isConfigured: { type: 'boolean' },
            runs: {
              type: 'array',
              items: objectOf({
                id: { type: 'string' },
                startedAt: { type: 'string', format: 'date-time' },
                endedAt: { type: ['string', 'null'], format: 'date-time' },
                status: { type: 'string', enum: ['RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED'] },
                message: { type: ['string', 'null'] },
                ordersCompared: { type: 'integer' },
                differences: {
                  type: 'array',
                  items: objectOf({
                    kind: { type: 'string', enum: ['MISSING', 'STATUS'] },
                    ref: { type: 'string' },
                    membershipId: { type: ['string', 'null'] },
                  }),
                },
              }),
            },
          }),
          ...refusals,
        },
      },
    },
    async () => {
      const runs = await app.db.jobRun.findMany({
        where: { job: RECONCILIATION },
        orderBy: { startedAt: 'desc' },
        take: RUNS_SHOWN,
      });
      return {
        isConfigured: helloAssoCredentials(config) !== null,
        runs: runs.map(({ id, startedAt, endedAt, status, message, summary }) => {
          const { ordersCompared = 0, differences = [] } = (summary ?? {}) as { ordersCompared?: number; differences?: Difference[] };
          return { id, startedAt: startedAt.toISOString(), endedAt: endedAt?.toISOString() ?? null, status, message, ordersCompared, differences };
        }),
      };
    },
  );

  // The address itself: administrators only, never to a program.
  app.get(
    '/secret',
    {
      config: { access: 'ADMIN' },
      schema: {
        summary: 'When the notification address was made, if it was',
        tags: ['helloasso'],
        response: { 200: objectOf({ createdAt: { type: ['string', 'null'], format: 'date-time' } }), ...refusals },
      },
    },
    async () => ({ createdAt: (await secretCreatedAt(app.db))?.toISOString() ?? null }),
  );

  app.post(
    '/secret',
    {
      config: { access: 'ADMIN' },
      schema: {
        summary: 'Make a new notification address, to give to HelloAsso',
        description: 'Shown this once. The previous address stops working at once.',
        tags: ['helloasso'],
        response: { 200: objectOf({ url: { type: 'string' } }), ...refusals },
      },
    },
    async (request) => ({ url: notificationUrl(config.PUBLIC_SITE_URL, await renewSecret(app.db, authorOf(request))) }),
  );
}
