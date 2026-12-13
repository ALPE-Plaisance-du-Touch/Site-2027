import type { FastifyInstance } from 'fastify';
import { authorOf, callerOf, ownSchoolsOnly } from '../auth/access.js';
import type { AppConfig } from '../config.js';
import {
  GENERAL_TOPICS,
  deleteMessage,
  handleMessage,
  inbox,
  readMessage,
  receiveMessage,
  type NewMessage,
} from '../contact/messages.js';
import type { ContactMessageState, ContactTopic } from '../generated/prisma/client.js';
import type { Mailer } from '../mail/mailer.js';
import { slugSchema } from './content-schemas.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_MESSAGE_LENGTH = 5000;
const MAX_ID_LENGTH = 64;
const MAX_TRAP_LENGTH = 200;

/** A person takes longer than that to fill in the form; a robot does not. */
export const MIN_FILLING_MS = 3000;

/** Per visitor, wide enough for several people behind one address. */
const VISITOR_LIMIT = { max: 20, timeWindow: '15 minutes' };
/** Per sender address: nobody can flood the association in someone else's name. */
const ADDRESS_LIMIT = { max: 5, timeWindow: '15 minutes' };

// Editors and the bureau; no program reads what families write.
// Editors and the bureau read every message; a head of list, those about its school.
const ALL_MESSAGES = ['EDITOR', 'BUREAU'] as const;
const READERS = { access: [...ALL_MESSAGES, 'HEAD_OF_LIST'] } as const;

const topicSchema = { type: 'string', enum: ['ACTION', 'SCHOOL', 'ASSOCIATION', 'MEMBERSHIP', 'OTHER'] } as const;
const stateSchema = { type: 'string', enum: ['TO_HANDLE', 'HANDLED'] } as const;

// Printable text with at least one character that is not a space: it goes into an e-mail header.
const oneLine = (maxLength: number) =>
  ({ type: 'string', maxLength, pattern: '^[^\\u0000-\\u001f\\u007f]*\\S[^\\u0000-\\u001f\\u007f]*$' }) as const;

type ContactBody = NewMessage & { website?: string; startedAt: number };

const summaryProperties = {
  id: { type: 'string' },
  name: { type: 'string' },
  email: { type: 'string' },
  topic: topicSchema,
  subject: { type: 'string', description: 'As the sender chose it' },
  receivedAt: { type: 'string', format: 'date-time' },
  state: stateSchema,
} as const;

const link = (properties: object) =>
  ({
    type: ['object', 'null'],
    required: Object.keys(properties),
    additionalProperties: false,
    properties,
  }) as const;

const messageSchema = {
  type: 'object',
  required: [...Object.keys(summaryProperties), 'message', 'mailedTo', 'handledAt', 'handledBy', 'action', 'school'],
  additionalProperties: false,
  properties: {
    ...summaryProperties,
    message: { type: 'string' },
    mailedTo: {
      type: 'array',
      items: { type: 'string' },
      description: 'The addresses it was mailed to, copy included. Empty: nobody was mailed',
    },
    handledAt: { type: ['string', 'null'], format: 'date-time' },
    handledBy: link({ id: { type: 'string' }, name: { type: 'string' } }),
    action: link({ id: { type: 'string' }, name: { type: 'string' } }),
    school: link({ id: { type: 'string' }, shortName: { type: 'string' } }),
  },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const TOO_MANY = { error: 'too_many_requests', message: 'Too many messages, retry later' } as const;

/** The form of the public site. */
export async function contactRoutes(
  app: FastifyInstance,
  { config, mailer }: { config: AppConfig; mailer: Mailer },
): Promise<void> {
  const checkAddressLimit = app.createRateLimit({
    ...ADDRESS_LIMIT,
    keyGenerator: (request) => (request.body as { email: string }).email,
  });

  app.post<{ Body: ContactBody }>(
    '/',
    {
      config: { access: 'public', rateLimit: VISITOR_LIMIT },
      schema: {
        summary: 'Write to the association',
        description: `Stored, then mailed to the addresses of its action, or to the general address. General topics: ${Object.keys(GENERAL_TOPICS).join(', ')}.`,
        tags: ['contact'],
        body: {
          type: 'object',
          required: ['name', 'email', 'topic', 'message', 'startedAt'],
          additionalProperties: false,
          properties: {
            name: oneLine(MAX_NAME_LENGTH),
            email: { type: 'string', format: 'email', maxLength: MAX_EMAIL_LENGTH },
            topic: topicSchema,
            action: { ...slugSchema, description: 'For the topic ACTION: a published action' },
            school: { ...slugSchema, description: 'For the topic SCHOOL: an active school' },
            message: { type: 'string', maxLength: MAX_MESSAGE_LENGTH, pattern: '\\S' },
            website: {
              type: 'string',
              maxLength: MAX_TRAP_LENGTH,
              description: 'Hidden from people: left empty, or the message is refused',
            },
            startedAt: {
              type: 'integer',
              minimum: 0,
              description: 'When the form was shown, in milliseconds since 1970',
            },
          },
        },
        response: {
          202: {
            type: 'object',
            required: ['status'],
            additionalProperties: false,
            properties: { status: { type: 'string', enum: ['accepted'] } },
          },
          400: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
      preHandler: async (request, reply) => {
        const { website, startedAt } = request.body;
        if (website || Date.now() - startedAt < MIN_FILLING_MS) {
          return reply.code(400).send({ error: 'refused', message: 'Message refused' });
        }
        request.body.email = request.body.email.toLowerCase();
        const limit = await checkAddressLimit(request);
        if (!limit.isAllowed && limit.isExceeded) {
          return reply.code(429).header('retry-after', limit.ttlInSeconds).send(TOO_MANY);
        }
      },
    },
    async (request, reply) => {
      const { website: _trap, startedAt: _startedAt, name, message, ...fields } = request.body;
      await receiveMessage(
        { db: app.db, mailer, log: request.log, siteUrl: config.PUBLIC_SITE_URL },
        { ...fields, name: name.trim(), message: message.trim() },
      );
      return reply.code(202).send({ status: 'accepted' });
    },
  );
}

/** The inbox of the administration. */
export async function contactMessageRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery & { state: ContactMessageState; topic?: ContactTopic } }>(
    '/',
    {
      config: READERS,
      schema: {
        summary: 'List the contact messages, newest first',
        tags: ['contact'],
        querystring: {
          type: 'object',
          properties: {
            state: { ...stateSchema, default: 'TO_HANDLE' },
            topic: topicSchema,
            ...pageQueryProperties,
          },
        },
        response: {
          200: (() => {
            const page = pageResponseSchema({
              type: 'object',
              required: Object.keys(summaryProperties),
              additionalProperties: false,
              properties: summaryProperties,
            });
            return {
              ...page,
              required: [...page.required, 'toHandle'],
              properties: {
                ...page.properties,
                toHandle: { type: 'integer', description: 'Messages to handle, whatever the filter' },
              },
            };
          })(),
          400: errorResponseSchema,
          ...refusals,
        },
      },
    },
    async (request) => {
      const { state, topic, ...page } = request.query;
      const { skip, take } = pageWindow(page);
      const schools = ownSchoolsOnly(callerOf(request), ALL_MESSAGES);
      return { ...(await inbox(app.db, { state, topic, schools }, skip, take)), ...page };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/:id',
    {
      config: READERS,
      schema: {
        summary: 'Read a contact message',
        tags: ['contact'],
        params: idParams,
        response: { 200: messageSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) => readMessage(app.db, request.params.id, ownSchoolsOnly(callerOf(request), ALL_MESSAGES)),
  );

  app.post<{ Params: { id: string } }>(
    '/:id/handle',
    {
      config: READERS,
      schema: {
        summary: 'Mark a contact message as handled',
        description: 'Once the answer has gone. Doing it twice changes nothing.',
        tags: ['contact'],
        params: idParams,
        response: { 200: messageSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) =>
      // A session always: no scope opens this route to a token.
      handleMessage(app.db, authorOf(request), request.account!.id, request.params.id, ownSchoolsOnly(callerOf(request), ALL_MESSAGES)),
  );

  app.delete<{ Params: { id: string } }>(
    '/:id',
    {
      config: { access: 'ADMIN' },
      schema: {
        summary: 'Delete a contact message',
        description: 'For spam, or for someone who asks to be forgotten. Others wait for their retention period.',
        tags: ['contact'],
        params: idParams,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      await deleteMessage(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
