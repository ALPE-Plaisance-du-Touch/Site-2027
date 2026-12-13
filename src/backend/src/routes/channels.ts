import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  CHANNEL,
  currentYear,
  followedChannels,
  listGaps,
  markInvited,
  recordGapNotification,
  requestsOf,
  setChannel,
  syncChannels,
  toInvite,
  upsertCommunities,
  upsertGaps,
  upsertRequests,
  type ChannelSettings,
  type ChannelSync,
  type CommunityInput,
  type GapInput,
  type GapNotification,
  type RequestInput,
} from '../channels/channels.js';
import { lookUp } from '../channels/populations.js';
import type { ChannelPopulation, GapState } from '../generated/prisma/client.js';
import { errorResponseSchema } from './errors.js';

// The workflows' own token, within an administrator's rights; no screen reads these.
const READ = { access: 'ADMIN', scope: 'channels:read' } as const;
const WRITE = { access: 'ADMIN', scope: 'channels:write' } as const;

const MAX_ID_LENGTH = 64;
const MAX_JID_LENGTH = 200;
const MAX_TEXT_LENGTH = 200;
const MAX_NOTES_LENGTH = 5000;
const MAX_BATCH = 500;

const POPULATIONS = ['EVERYONE', 'MEMBERS', 'BOARD', 'BUREAU', 'HEADS_OF_LIST'] as const;
const HANDLINGS = ['FREE', 'MANUAL', 'ACCEPT_IF_CONFORM', 'ACCEPT_OR_REFUSE'] as const;
const KINDS = ['COMMUNITY', 'ANNOUNCEMENTS', 'CHANNEL'] as const;
const REASONS = ['UNKNOWN', 'NOT_MEMBER', 'NO_MANDATE', 'NOT_BUREAU', 'NOT_HEAD_OF_LIST'] as const;
const GAP_STATES = ['TO_HANDLE', 'REMINDED', 'TOLERATED', 'REMOVED', 'REGULARISED'] as const;
const REQUEST_STATES = ['TO_HANDLE', 'HANDLED', 'WITHDRAWN'] as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties, required: string[] = Object.keys(properties)) =>
  ({ type: 'object', required, additionalProperties: false, properties }) as const;
const optional = { type: ['string', 'null'] } as const;
const nullable = <Schema extends Record<string, unknown>>(schema: Schema) => ({ ...schema, type: ['object', 'null'] });
const jid = { type: 'string', minLength: 1, maxLength: MAX_JID_LENGTH } as const;
const dateTime = { type: 'string', format: 'date-time' } as const;
const nullableDate = { type: ['string', 'null'], format: 'date-time' } as const;
const count = { type: ['integer', 'null'], minimum: 0 } as const;
const person = nullable(objectOf({ id: { type: 'string' }, firstName: { type: 'string' }, lastName: { type: 'string' } }));
const batchOf = (item: Record<string, unknown>) => objectOf({ items: { type: 'array', minItems: 1, maxItems: MAX_BATCH, items: item } });
const done = objectOf({ count: { type: 'integer' } });

const channelSchema = objectOf({
  id: { type: 'string' },
  name: { type: 'string' },
  whatsappJid: { type: 'string' },
  kind: { type: ['string', 'null'], enum: [...KINDS, null] },
  population: { type: 'string', enum: POPULATIONS },
  requestHandling: { type: 'string', enum: HANDLINGS },
  isMonitored: { type: 'boolean' },
  approvalRequired: { type: 'boolean' },
  participants: count,
  memberParticipants: count,
  pendingRequests: count,
  lastSyncAt: nullableDate,
  notes: optional,
  community: nullable(objectOf({ id: { type: 'string' }, name: { type: 'string' }, whatsappJid: { type: 'string' }, isActive: { type: 'boolean' } })),
});

const gapSchema = objectOf({
  id: { type: 'string' },
  key: { type: 'string' },
  participantJid: { type: 'string' },
  phone: optional,
  whatsappName: optional,
  reason: { type: 'string', enum: REASONS },
  state: { type: 'string', enum: GAP_STATES },
  isChannelAdmin: { type: 'boolean' },
  isStillPresent: { type: 'boolean' },
  firstSeenAt: dateTime,
  lastSeenAt: dateTime,
  notes: optional,
  notifications: { type: 'integer', description: 'The step of the notifications reached, as the workflow wrote it' },
  lastNotifiedAt: nullableDate,
  notifyRequested: { type: 'boolean' },
  lastNotificationResult: { description: 'As the workflow reported it', type: ['object', 'array', 'null'], additionalProperties: true },
  channel: objectOf({ id: { type: 'string' }, whatsappJid: { type: 'string' }, name: { type: 'string' } }),
  guardian: person,
});

const requestSchema = objectOf({
  id: { type: 'string' },
  requesterJid: { type: 'string' },
  phone: optional,
  requestedAt: dateTime,
  state: { type: 'string', enum: REQUEST_STATES },
  decision: { type: ['string', 'null'], enum: ['ACCEPTED', 'REFUSED', null] },
  decidedBy: { type: ['string', 'null'], enum: ['BOT', 'ADMIN', null] },
  decidedAt: nullableDate,
  isConform: { type: ['boolean', 'null'] },
  reason: optional,
  isAfterRefusal: { type: 'boolean' },
  previousRequests: { type: 'integer' },
  channel: objectOf({ id: { type: 'string' }, whatsappJid: { type: 'string' }, name: { type: 'string' } }),
  guardian: person,
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const onWrite = { 400: errorResponseSchema, ...refusals, 404: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });

/** Dates as text, as every answer of the API gives them. */
const dated = <Row extends Record<string, unknown>>(row: Row) =>
  Object.fromEntries(Object.entries(row).map(([name, value]) => [name, value instanceof Date ? value.toISOString() : value])) as {
    [Name in keyof Row]: Row[Name] extends Date ? string : Row[Name] extends Date | null ? string | null : Row[Name];
  };

export async function channelRoutes(app: FastifyInstance): Promise<void> {
  const tags = ['channels'];

  app.get('/', {
    config: READ,
    schema: { summary: 'The channels followed: those of an active community, or of none', tags, response: { 200: objectOf({ items: { type: 'array', items: channelSchema } }), ...refusals } },
  }, async () => ({ items: (await followedChannels(app.db)).map(dated) }));

  app.patch<{ Params: { id: string }; Body: ChannelSettings }>('/:id', {
    config: WRITE,
    schema: {
      summary: 'Set what a channel expects: its population, how requests are handled, whether it is monitored',
      tags,
      params: idParams,
      body: objectOf(
        {
          population: { type: 'string', enum: POPULATIONS },
          requestHandling: { type: 'string', enum: HANDLINGS },
          isMonitored: { type: 'boolean' },
          notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
        },
        [],
      ),
      response: { 200: channelSchema, ...onWrite },
    },
  }, async (request) => {
    await setChannel(app.db, authorOf(request), request.params.id, request.body);
    return dated(await app.db.channel.findUniqueOrThrow({ where: { id: request.params.id }, select: CHANNEL }));
  });

  app.post<{ Body: { items: CommunityInput[] } }>('/communities', {
    config: WRITE,
    schema: {
      summary: 'Record communities, created or updated by their identifier',
      tags,
      body: batchOf(objectOf({ jid, name: { type: 'string', minLength: 1, maxLength: MAX_TEXT_LENGTH }, isActive: { type: 'boolean' }, notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH }, schoolId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH } }, ['jid', 'name'])),
      response: { 200: done, ...onWrite },
    },
  }, async (request) => ({ count: await upsertCommunities(app.db, authorOf(request), request.body.items) }));

  app.post<{ Body: { items: ChannelSync[] } }>('/sync', {
    config: WRITE,
    schema: {
      summary: 'Record what the messaging service says of channels: names and counters, by their identifier',
      tags,
      body: batchOf(
        objectOf(
          {
            jid,
            name: { type: 'string', minLength: 1, maxLength: MAX_TEXT_LENGTH },
            communityJid: { ...jid, type: ['string', 'null'] },
            kind: { type: ['string', 'null'], enum: [...KINDS, null] },
            approvalRequired: { type: 'boolean' },
            participants: count,
            memberParticipants: count,
            pendingRequests: count,
          },
          ['jid', 'name'],
        ),
      ),
      response: { 200: done, ...onWrite },
    },
  }, async (request) => ({ count: await syncChannels(app.db, authorOf(request), request.body.items) }));

  app.post<{ Body: { population: ChannelPopulation; phones: string[] } }>('/lookup', {
    config: READ,
    schema: {
      summary: 'Whether phones belong to a population this school year, with the reason and the person found',
      description: 'MEMBERS: a parent of a member family. BOARD: a mandate in force, or the head of a list of the year. BUREAU: a mandate of the bureau. HEADS_OF_LIST: the head of a list of the year. A read, sent as POST for its list of phones.',
      tags,
      body: objectOf({ population: { type: 'string', enum: POPULATIONS }, phones: { type: 'array', minItems: 1, maxItems: MAX_BATCH, items: { type: 'string', maxLength: 40 } } }),
      response: {
        200: objectOf({
          items: {
            type: 'array',
            items: objectOf({ phone: { type: 'string' }, isConform: { type: 'boolean' }, reason: { type: ['string', 'null'], enum: [...REASONS, null] }, guardian: person }),
          },
        }),
        400: errorResponseSchema,
        ...refusals,
      },
    },
  }, async (request) => ({ items: await lookUp(app.db, request.body.population, request.body.phones) }));

  app.get<{ Querystring: { channel?: string; state?: GapState[]; notifyRequested?: boolean } }>('/gaps', {
    config: READ,
    schema: {
      summary: 'Gaps, of a channel or of all, with the notifications the workflow recorded',
      tags,
      querystring: objectOf(
        {
          channel: { type: 'string', maxLength: MAX_ID_LENGTH },
          state: { type: 'array', items: { type: 'string', enum: GAP_STATES } },
          notifyRequested: { type: 'boolean' },
        },
        [],
      ),
      response: { 200: objectOf({ items: { type: 'array', items: gapSchema } }), 400: errorResponseSchema, ...refusals },
    },
  }, async (request) => {
    const { channel, state, notifyRequested } = request.query;
    return { items: (await listGaps(app.db, { channelId: channel, states: state, notifyRequested })).map(dated) };
  });

  app.post<{ Body: { items: GapInput[] } }>('/gaps', {
    config: WRITE,
    schema: {
      summary: 'Record gaps, created or updated by their key',
      description: 'The key joins the channel’s identifier and the participant’s. Sending the same batch twice gives the same rows.',
      tags,
      body: batchOf(
        objectOf(
          {
            key: jid,
            channelJid: jid,
            participantJid: jid,
            phone: { type: ['string', 'null'], maxLength: 40 },
            whatsappName: { type: ['string', 'null'], maxLength: MAX_TEXT_LENGTH },
            reason: { type: 'string', enum: REASONS },
            state: { type: 'string', enum: GAP_STATES },
            isChannelAdmin: { type: 'boolean' },
            isStillPresent: { type: 'boolean' },
            seenAt: dateTime,
            notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
            guardianId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH },
            notifyRequested: { type: 'boolean' },
          },
          ['key', 'channelJid', 'participantJid', 'reason', 'seenAt'],
        ),
      ),
      response: { 200: done, ...onWrite },
    },
  }, async (request) => ({ count: await upsertGaps(app.db, authorOf(request), request.body.items) }));

  app.post<{ Params: { key: string }; Body: GapNotification }>('/gaps/:key/notification', {
    config: WRITE,
    schema: {
      summary: 'Record the step of a gap’s notifications and the result of its message and removals',
      description: 'Data only: the site computes no step due; the workflow decides and reports.',
      tags,
      params: objectOf({ key: jid }),
      body: objectOf(
        {
          notifications: { type: 'integer', minimum: 0, maximum: 20 },
          notifiedAt: nullableDate,
          result: { type: ['object', 'array', 'null'], description: 'The message and each removal, as the workflow reports them' },
          notifyRequested: { type: 'boolean' },
          state: { type: 'string', enum: GAP_STATES },
        },
        ['notifications'],
      ),
      response: { 200: gapSchema, ...onWrite },
    },
  }, async (request) => dated(await recordGapNotification(app.db, authorOf(request), request.params.key, request.body)));

  app.get<{ Params: { id: string }; Querystring: { requester?: string } }>('/:id/requests', {
    config: READ,
    schema: {
      summary: 'The requests on a channel, of one requester or of all, with an administrator’s decision',
      tags,
      params: idParams,
      querystring: objectOf({ requester: jid }, []),
      response: { 200: objectOf({ items: { type: 'array', items: requestSchema } }), 400: errorResponseSchema, ...refusals },
    },
  }, async (request) => ({ items: (await requestsOf(app.db, request.params.id, request.query.requester)).map(dated) }));

  app.post<{ Body: { items: RequestInput[] } }>('/requests', {
    config: WRITE,
    schema: {
      summary: 'Record requests, created or updated by their channel and requester',
      tags,
      body: batchOf(
        objectOf(
          {
            channelJid: jid,
            requesterJid: jid,
            phone: { type: ['string', 'null'], maxLength: 40 },
            requestedAt: dateTime,
            state: { type: 'string', enum: REQUEST_STATES },
            decision: { type: ['string', 'null'], enum: ['ACCEPTED', 'REFUSED', null] },
            decidedBy: { type: ['string', 'null'], enum: ['BOT', 'ADMIN', null] },
            decidedAt: nullableDate,
            isConform: { type: ['boolean', 'null'] },
            reason: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
            isAfterRefusal: { type: 'boolean' },
            previousRequests: { type: 'integer', minimum: 0 },
            guardianId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH },
          },
          ['channelJid', 'requesterJid', 'requestedAt'],
        ),
      ),
      response: { 200: done, ...onWrite },
    },
  }, async (request) => ({ count: await upsertRequests(app.db, authorOf(request), request.body.items) }));

  app.get('/invitations', {
    config: READ,
    schema: {
      summary: 'The members to invite to the members’ channel: one per phone, never invited',
      tags,
      response: {
        200: objectOf({ items: { type: 'array', items: objectOf({ phone: { type: 'string' }, guardianIds: { type: 'array', items: { type: 'string' } } }) } }),
        ...refusals,
      },
    },
  }, async () => ({ items: await toInvite(app.db) }));

  app.post<{ Body: { guardianIds: string[]; invitedAt: string } }>('/invitations', {
    config: WRITE,
    schema: {
      summary: 'Record that people were invited to the members’ channel',
      tags,
      body: objectOf({ guardianIds: { type: 'array', minItems: 1, maxItems: MAX_BATCH, items: { type: 'string', maxLength: MAX_ID_LENGTH } }, invitedAt: dateTime }),
      response: { 200: done, ...onWrite },
    },
  }, async (request) => ({ count: await markInvited(app.db, authorOf(request), request.body.guardianIds, request.body.invitedAt) }));

  app.get('/year', {
    config: READ,
    schema: {
      summary: 'The year families join today, and its membership form when set',
      tags,
      response: { 200: objectOf({ schoolYear: { type: 'string' }, firstYear: { type: 'integer' }, membershipUrl: optional }), ...refusals },
    },
  }, () => currentYear(app.db));
}
