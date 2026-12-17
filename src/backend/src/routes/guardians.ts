import type { FastifyInstance } from 'fastify';
import { authorOf, requireMigration } from '../auth/access.js';
import { ApiError } from '../errors.js';
import type { Guardian, Prisma } from '../generated/prisma/client.js';
import {
  createGuardian,
  deleteGuardian,
  updateGuardian,
  type GuardianInput,
  type NewGuardian,
} from '../reference/guardians.js';
import { storedPhone } from '../management/normalize.js';
import { WITH_DETAILS } from '../reference/mandates.js';
import { errorResponseSchema } from './errors.js';
import { mandateSchema, presentMandate } from './mandates.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';

const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_ID_LENGTH = 64;
const MAX_PHONE_LENGTH = 30;
const MAX_TEXT_LENGTH = 120;

// A program lists, creates and corrects the people of the mandates, as a migration brings those of
// past bureaus. Everything stored about a person, and deleting one, stay with the back-office.
const BUREAU = { access: 'BUREAU' } as const;
const READ = { ...BUREAU, scope: 'reference:read' } as const;
const WRITE = { ...BUREAU, scope: 'reference:write' } as const;

const inputProperties = {
  // At least one character that is not a space.
  firstName: { type: 'string', maxLength: MAX_NAME_LENGTH, pattern: '\\S' },
  lastName: { type: 'string', maxLength: MAX_NAME_LENGTH, pattern: '\\S' },
  email: { type: ['string', 'null'], format: 'email', maxLength: MAX_EMAIL_LENGTH },
} as const;

/** What a family's screen manages: a migration alone gives it to a person without a family. */
const CONTACT_FIELDS = ['phone', 'occupation', 'careersForum'] as const;
const contactProperties = {
  phone: { type: ['string', 'null'], maxLength: MAX_PHONE_LENGTH, description: 'Migration only. As typed: stored as +33612345678' },
  occupation: { type: ['string', 'null'], maxLength: MAX_TEXT_LENGTH, description: 'Migration only' },
  careersForum: {
    type: ['string', 'null'],
    enum: ['TO_CONTACT', 'CONTACTED', 'SPEAKS', 'DECLINED', null],
    description: 'Migration only',
  },
} as const;

const guardianProperties = {
  id: { type: 'string' },
  firstName: { type: 'string' },
  lastName: { type: 'string' },
  email: { type: ['string', 'null'] },
  createdAt: { type: 'string', format: 'date-time' },
} as const;

const guardianSchema = {
  type: 'object',
  required: Object.keys(guardianProperties),
  additionalProperties: false,
  properties: guardianProperties,
} as const;

const completeGuardianSchema = {
  ...guardianSchema,
  required: [
    ...guardianSchema.required,
    'phone',
    'occupation',
    'careersForum',
    'channelInvitedAt',
    'family',
    'isLinkedToAccount',
    'mandates',
    'attendances',
  ],
  properties: {
    ...guardianProperties,
    phone: { type: ['string', 'null'], description: 'Like +33612345678' },
    occupation: { type: ['string', 'null'] },
    careersForum: { type: ['string', 'null'] },
    channelInvitedAt: { type: ['string', 'null'], format: 'date-time' },
    family: {
      type: ['object', 'null'],
      required: ['id', 'name', 'rank'],
      additionalProperties: false,
      properties: { id: { type: 'string' }, name: { type: 'string' }, rank: { type: ['string', 'null'] } },
    },
    isLinkedToAccount: {
      type: 'boolean',
      description: 'Only an administrator may then change or delete the person',
    },
    mandates: { type: 'array', items: mandateSchema },
    attendances: {
      type: 'array',
      description: 'The internal events the person came to, newest first',
      items: {
        type: 'object',
        required: ['id', 'title', 'startsAt'],
        additionalProperties: false,
        properties: { id: { type: 'string' }, title: { type: 'string' }, startsAt: { type: 'string', format: 'date-time' } },
      },
    },
  },
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

type WithId = { Params: { id: string } };

function present({ id, firstName, lastName, email, createdAt }: Guardian) {
  return { id, firstName, lastName, email, createdAt: createdAt.toISOString() };
}

function tidy<Input extends Partial<GuardianInput>>(input: Input): Input {
  return {
    ...input,
    ...(input.firstName && { firstName: input.firstName.trim() }),
    ...(input.lastName && { lastName: input.lastName.trim() }),
    ...(input.email && { email: input.email.toLowerCase() }),
  };
}

export async function guardianRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery & { search?: string } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'List guardians by last name',
        tags: ['guardians'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string', maxLength: MAX_NAME_LENGTH, description: 'Name or e-mail' },
            ...pageQueryProperties,
          },
        },
        response: { 200: pageResponseSchema(guardianSchema), ...refusals },
      },
    },
    async (request) => {
      const { search = '', page, pageSize } = request.query;
      // Each word somewhere, so that "Camille Martin" and "Martin Camille" both work.
      const where: Prisma.GuardianWhereInput = {
        AND: search
          .split(/\s+/)
          .filter(Boolean)
          .map((word) => {
            const matches = { contains: word, mode: 'insensitive' } as const;
            return { OR: [{ firstName: matches }, { lastName: matches }, { email: matches }] };
          }),
      };
      const [guardians, total] = await Promise.all([
        app.db.guardian.findMany({
          where,
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.guardian.count({ where }),
      ]);
      return { items: guardians.map(present), total, page, pageSize };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: BUREAU,
      schema: {
        summary: 'Read everything stored about a guardian',
        description: 'Answers a request for access to personal data.',
        tags: ['guardians'],
        params: idParamsSchema,
        response: { 200: completeGuardianSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const guardian = await app.db.guardian.findUnique({
        where: { id: request.params.id },
        include: {
          account: { select: { id: true } },
          family: { select: { id: true, name: true } },
          attendances: {
            orderBy: { event: { startsAt: 'desc' } },
            select: { event: { select: { id: true, title: true, startsAt: true } } },
          },
          mandates: {
            include: WITH_DETAILS,
            orderBy: [{ schoolYear: { firstYear: 'desc' } }, { body: 'asc' }, { position: 'asc' }],
          },
        },
      });
      if (!guardian) throw new ApiError(404, 'not_found', 'Guardian not found');
      return {
        ...present(guardian),
        phone: guardian.phone,
        occupation: guardian.occupation,
        careersForum: guardian.careersForum,
        channelInvitedAt: guardian.channelInvitedAt?.toISOString() ?? null,
        family: guardian.family && { ...guardian.family, rank: guardian.rank },
        isLinkedToAccount: guardian.account !== null,
        mandates: guardian.mandates.map(presentMandate),
        attendances: guardian.attendances.map(({ event }) => ({ ...event, startsAt: event.startsAt.toISOString() })),
      };
    },
  );

  app.post<{ Body: NewGuardian }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create a guardian',
        description: 'The phone, the occupation and the careers forum come from a migration (`import:write`) only.',
        tags: ['guardians'],
        body: {
          type: 'object',
          required: ['firstName', 'lastName'],
          additionalProperties: false,
          properties: { ...inputProperties, ...contactProperties },
        },
        response: { 201: guardianSchema, 400: errorResponseSchema, ...refusals },
      },
    },
    async (request, reply) => {
      const { phone, ...input } = request.body;
      if (CONTACT_FIELDS.some((field) => request.body[field] !== undefined)) requireMigration(request, CONTACT_FIELDS.join(', '));
      const stored = phone && storedPhone(phone);
      if (phone && !stored) throw new ApiError(400, 'invalid_phone', 'This is not a phone number');
      const guardian = await createGuardian(app.db, authorOf(request), { ...tidy(input), ...(stored && { phone: stored }) });
      return reply.code(201).send(present(guardian));
    },
  );

  app.patch<WithId & { Body: Partial<GuardianInput> }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Correct the name or the e-mail address of a guardian',
        tags: ['guardians'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: inputProperties,
        },
        response: {
          200: guardianSchema,
          400: errorResponseSchema,
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    async (request) =>
      present(
        await updateGuardian(app.db, authorOf(request), request.params.id, tidy(request.body)),
      ),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: BUREAU,
      schema: {
        summary: 'Delete a guardian. Their functions stay in the archive, without a name',
        tags: ['guardians'],
        params: idParamsSchema,
        response: {
          204: { type: 'null', description: 'Deleted' },
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await deleteGuardian(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
