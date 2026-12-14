import type { FastifyInstance } from 'fastify';
import { authorOf, isMigration, requireMigration } from '../auth/access.js';
import type { AppConfig } from '../config.js';
import type { Mailer } from '../mail/mailer.js';
import {
  HISTORY_FIELDS,
  MEMBERSHIP_FILTERS,
  MEMBERSHIP_MANAGERS,
  createMembership,
  deleteMembership,
  listMemberships,
  markPaymentReceived,
  readMembership,
  reminders,
  updateMembership,
  yearSummary,
  type MembershipChange,
  type MembershipFilter,
  type MembershipHistory,
  type MembershipServices,
  type NewMembership,
} from '../management/memberships.js';
import { NEWEST_YEAR, OLDEST_YEAR, membershipFirstYear } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const READ = { access: MEMBERSHIP_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: MEMBERSHIP_MANAGERS, scope: 'management:write' } as const;

const MAX_ID_LENGTH = 64;
const MAX_EMAIL_LENGTH = 254;
const MAX_TEXT_LENGTH = 120;
const MAX_COMMENT_LENGTH = 5000;
// Far beyond any fee or donation of a parents' association, in cents.
const MAX_AMOUNT_CENTS = 1_000_000;

const STATUSES = ['PENDING', 'VALIDATED', 'REFUNDED', 'CANCELLED'] as const;
const MEANS = ['CARD', 'CHEQUE', 'CASH'] as const;
const ORIGINS = ['HELLOASSO', 'WORDPRESS', 'MANUAL'] as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const optional = { type: ['string', 'null'] } as const;
const dateTime = { type: 'string', format: 'date-time' } as const;
const amount = { type: 'integer', minimum: 0, maximum: MAX_AMOUNT_CENTS } as const;

const yearQuery = {
  year: { type: 'integer', minimum: OLDEST_YEAR, maximum: NEWEST_YEAR, description: 'First calendar year: 2026 for 2026-2027. The year families join today when left out' },
} as const;

const membershipSchema = objectOf({
  id: { type: 'string' },
  family: objectOf({ id: { type: 'string' }, name: { type: 'string' } }),
  firstYear: { type: 'integer' },
  joinedAt: dateTime,
  helloAssoRef: optional,
  status: { type: 'string', enum: STATUSES },
  paymentMeans: { type: 'string', enum: MEANS },
  rate: optional,
  feeCents: { type: 'integer' },
  donationCents: { type: 'integer' },
  paymentReceivedAt: { type: ['string', 'null'], format: 'date-time' },
  paymentReceivedBy: { ...objectOf({ id: { type: 'string' }, name: { type: 'string' } }), type: ['object', 'null'] },
  payerEmail: optional,
  origin: { type: 'string', enum: ORIGINS },
  comment: { ...optional, description: 'Internal: never shown to the family' },
  isDouble: { type: 'boolean', description: 'The family holds another membership of this year' },
  createdAt: dateTime,
});

const summarySchema = objectOf({
  firstYear: { type: 'integer' },
  exists: { type: 'boolean', description: 'Whether this school year is set up' },
  feeCents: { type: ['integer', 'null'] },
  validated: { type: 'integer' },
  pending: { type: 'integer' },
  toReceive: { type: 'integer', description: 'Cheques and cash waiting to be received' },
  doubles: { type: 'integer', description: 'Families holding several memberships of the year' },
  otherSchools: { type: 'integer', description: 'Member families with a school typed by hand' },
});

const reminderSchema = objectOf({
  id: { type: 'string' },
  name: { type: 'string' },
  guardians: {
    type: 'array',
    items: objectOf({
      id: { type: 'string' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
      email: optional,
      phone: optional,
    }),
  },
});

const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });
const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const onWrite = { 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema } as const;

type WithId = { Params: { id: string } };
type Detail = Awaited<ReturnType<typeof readMembership>>;

function present({ schoolYear, joinedAt, paymentReceivedAt, createdAt, ...membership }: Detail) {
  return {
    ...membership,
    firstYear: schoolYear.firstYear,
    joinedAt: joinedAt.toISOString(),
    paymentReceivedAt: paymentReceivedAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
  };
}

const trimmed = (text: string | null | undefined) => (typeof text === 'string' ? text.trim() || null : text);

export async function membershipRoutes(
  app: FastifyInstance,
  { config, mailer }: { config: AppConfig; mailer: Mailer },
): Promise<void> {
  const services = (log: MembershipServices['log']): MembershipServices => ({
    db: app.db,
    mailer,
    log,
    siteUrl: config.PUBLIC_SITE_URL,
  });

  app.get<{ Querystring: { year?: number } }>(
    '/summary',
    {
      config: READ,
      schema: {
        summary: 'The figures of a year’s memberships',
        tags: ['memberships'],
        querystring: { type: 'object', additionalProperties: false, properties: yearQuery },
        response: { 200: summarySchema, 400: errorResponseSchema, ...refusals },
      },
    },
    (request) => yearSummary(app.db, request.query.year ?? membershipFirstYear()),
  );

  app.get<{ Querystring: PageQuery & { year?: number; filter?: MembershipFilter } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'A year’s memberships, newest first',
        description:
          '`to-receive`: cheques and cash not received yet. `doubles`: the families holding several memberships of the year. `other-schools`: the families with a school typed by hand.',
        tags: ['memberships'],
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { ...yearQuery, filter: { type: 'string', enum: MEMBERSHIP_FILTERS, default: 'all' }, ...pageQueryProperties },
        },
        response: { 200: pageResponseSchema(membershipSchema), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => {
      const { year = membershipFirstYear(), filter = 'all', page, pageSize } = request.query;
      const { items, total } = await listMemberships(app.db, year, filter, pageWindow({ page, pageSize }));
      return { items: items.map(present), total, page, pageSize };
    },
  );

  app.get<{ Querystring: PageQuery & { year?: number } }>(
    '/reminders',
    {
      config: READ,
      schema: {
        summary: 'The families of the year before that have not joined this one',
        description: '`period` says whether they are still to renew (until 30 September) or did not rejoin.',
        tags: ['memberships'],
        querystring: { type: 'object', additionalProperties: false, properties: { ...yearQuery, ...pageQueryProperties } },
        response: {
          200: {
            ...pageResponseSchema(reminderSchema),
            required: ['items', 'total', 'page', 'pageSize', 'period'],
            properties: {
              ...pageResponseSchema(reminderSchema).properties,
              period: { type: 'string', enum: ['TO_RENEW', 'NOT_REJOINED'] },
            },
          },
          400: errorResponseSchema,
          ...refusals,
        },
      },
    },
    async (request) => {
      const { year = membershipFirstYear(), page, pageSize } = request.query;
      return { ...(await reminders(app.db, year, pageWindow({ page, pageSize }))), page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'Read a membership',
        tags: ['memberships'],
        params: idParams,
        response: { 200: membershipSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => present(await readMembership(app.db, request.params.id)),
  );

  app.post<{ Body: NewMembership & MembershipHistory }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Type a membership by hand',
        description:
          'A cheque or cash waits to be received unless `paymentReceived` says it is in hand. A second membership of the same family and year is a double: the administrators are mailed once. A migration token (`import:write`) may give the history of a membership, and mails nobody.',
        tags: ['memberships'],
        body: {
          type: 'object',
          required: ['familyId', 'firstYear', 'paymentMeans'],
          additionalProperties: false,
          properties: {
            familyId: { type: 'string', maxLength: MAX_ID_LENGTH },
            firstYear: yearQuery.year,
            joinedAt: { ...dateTime, description: 'Now when left out' },
            paymentMeans: { type: 'string', enum: MEANS },
            rate: { type: ['string', 'null'], maxLength: MAX_TEXT_LENGTH },
            feeCents: { ...amount, description: 'The fee of the year when left out' },
            donationCents: amount,
            payerEmail: { type: ['string', 'null'], format: 'email', maxLength: MAX_EMAIL_LENGTH },
            comment: { type: ['string', 'null'], maxLength: MAX_COMMENT_LENGTH },
            paymentReceived: { type: 'boolean' },
            origin: { type: 'string', enum: ORIGINS, description: 'Migration only: where it was first recorded' },
            helloAssoRef: { type: 'string', minLength: 1, maxLength: MAX_TEXT_LENGTH, description: 'Migration only: the HelloAsso item, unique' },
            status: { type: 'string', enum: STATUSES, description: 'Migration only' },
            paymentReceivedAt: { ...dateTime, description: 'Migration only: when the cheque or cash was received' },
          },
        },
        response: { 201: membershipSchema, ...onWrite },
      },
    },
    async (request, reply) => {
      const { rate, comment, payerEmail, origin, helloAssoRef, status, paymentReceivedAt, ...body } = request.body;
      const history = { origin, helloAssoRef, status, paymentReceivedAt };
      if (HISTORY_FIELDS.some((field) => history[field] !== undefined)) requireMigration(request, 'origin, helloAssoRef, status, paymentReceivedAt');
      const created = await createMembership(
        services(request.log),
        authorOf(request),
        { ...body, rate: trimmed(rate), comment: trimmed(comment), payerEmail: trimmed(payerEmail) },
        isMigration(request) ? history : undefined,
      );
      return reply.code(201).send(present(await readMembership(app.db, created.id)));
    },
  );

  app.post<WithId>(
    '/:id/payment-received',
    {
      config: WRITE,
      schema: {
        summary: 'Mark a cheque or cash received: it validates the membership',
        tags: ['memberships'],
        params: idParams,
        response: { 200: membershipSchema, ...onWrite },
      },
    },
    async (request) => {
      await markPaymentReceived(app.db, authorOf(request), request.params.id);
      return present(await readMembership(app.db, request.params.id));
    },
  );

  app.patch<WithId & { Body: MembershipChange }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Cancel, refund or restore a membership, or change its comment',
        tags: ['memberships'],
        params: idParams,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: {
            status: { type: 'string', enum: STATUSES },
            comment: { type: ['string', 'null'], maxLength: MAX_COMMENT_LENGTH },
          },
        },
        response: { 200: membershipSchema, ...onWrite },
      },
    },
    async (request) => {
      const { comment, ...body } = request.body;
      await updateMembership(services(request.log), authorOf(request), request.params.id, {
        ...body,
        ...(comment !== undefined && { comment: trimmed(comment) ?? null }),
      });
      return present(await readMembership(app.db, request.params.id));
    },
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a membership typed by hand; the others are cancelled or refunded instead',
        tags: ['memberships'],
        params: idParams,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      await deleteMembership(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
