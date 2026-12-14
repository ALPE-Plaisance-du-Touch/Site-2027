import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import {
  WITH_DETAILS,
  createMandate,
  deleteMandate,
  endMandate,
  moveMandate,
  renewMandates,
  updateMandate,
  type MandateRecord,
  type MandateSettings,
  type NewMandate,
} from '../reference/mandates.js';
import { labelOfYear } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';

const MAX_EMAIL_LENGTH = 254;
const MAX_NOTES_LENGTH = 2000;
const MAX_ID_LENGTH = 64;

// A mandate may give rights: no token hands them out, except an administrator's migration token,
// which brings the bureaus of past years (`import:write`).
const BUREAU = { access: 'BUREAU', scope: 'import:write' } as const;

const idSchema = { type: 'string', maxLength: MAX_ID_LENGTH } as const;
const nullableDateSchema = { type: ['string', 'null'], format: 'date-time' } as const;

const functionSchema = {
  type: 'string',
  enum: [
    'PRESIDENT',
    'VICE_PRESIDENT_HIGH',
    'VICE_PRESIDENT_MIDDLE',
    'VICE_PRESIDENT_PRIMARY',
    'TREASURER',
    'DEPUTY_TREASURER',
    'SECRETARY',
    'DEPUTY_SECRETARY',
    'WEBMASTER',
    'COMMUNICATION',
    'TECHNICAL_COMMISSION',
    'MENU_COMMISSION',
    'BOARD_MEMBER',
  ],
} as const;
const bodySchema = { type: 'string', enum: ['BUREAU', 'BOARD'] } as const;

const settingsProperties = {
  function: functionSchema,
  body: bodySchema,
  schoolId: { ...idSchema, type: ['string', 'null'], description: 'For a vice-presidency only' },
  functionEmail: {
    type: ['string', 'null'],
    format: 'email',
    maxLength: MAX_EMAIL_LENGTH,
    description: 'Address of the association for this function, not the person’s own',
  },
  displayConsent: {
    type: 'boolean',
    description: 'The person agrees to have their name published, for this mandate',
  },
  photoId: {
    ...idSchema,
    type: ['string', 'null'],
    description: 'An image of the library, shown on the site with the display consent only',
  },
  notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
} as const;

function nullableObject<Properties extends object>(properties: Properties) {
  return {
    type: ['object', 'null'],
    required: Object.keys(properties),
    additionalProperties: false,
    properties,
  } as const;
}

const mandateProperties = {
  id: { type: 'string' },
  schoolYear: {
    type: 'object',
    required: ['id', 'label'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, label: { type: 'string' } },
  },
  guardian: {
    ...nullableObject({
      id: { type: 'string' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
    }),
    description: 'Null once the person has been deleted',
  },
  function: functionSchema,
  body: bodySchema,
  school: nullableObject({ id: { type: 'string' }, shortName: { type: 'string' } }),
  functionEmail: { type: ['string', 'null'] },
  displayConsentAt: nullableDateSchema,
  photoId: { type: ['string', 'null'] },
  endedAt: nullableDateSchema,
  notes: { type: ['string', 'null'] },
} as const;

export const mandateSchema = {
  type: 'object',
  required: Object.keys(mandateProperties),
  additionalProperties: false,
  properties: mandateProperties,
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: idSchema },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const refusalsOnOne = {
  400: errorResponseSchema,
  ...refusals,
  404: errorResponseSchema,
  409: errorResponseSchema,
} as const;

type WithId = { Params: { id: string } };

export function presentMandate(mandate: MandateRecord) {
  return {
    id: mandate.id,
    schoolYear: {
      id: mandate.schoolYear.id,
      label: labelOfYear(mandate.schoolYear.firstYear),
    },
    guardian: mandate.guardian,
    function: mandate.function,
    body: mandate.body,
    school: mandate.school,
    functionEmail: mandate.functionEmail,
    displayConsentAt: mandate.displayConsentAt?.toISOString() ?? null,
    photoId: mandate.photoId,
    endedAt: mandate.endedAt?.toISOString() ?? null,
    notes: mandate.notes,
  };
}

/** Empty notes are no notes. */
function trimNotes<Input extends Partial<MandateSettings>>(input: Input): Input {
  return typeof input.notes === 'string' ? { ...input, notes: input.notes.trim() || null } : input;
}

export async function mandateRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { schoolYearId: string } }>(
    '/',
    {
      config: BUREAU,
      schema: {
        summary: 'List every mandate of a school year, in display order',
        description: 'Ended mandates included: see endedAt.',
        tags: ['mandates'],
        querystring: {
          type: 'object',
          required: ['schoolYearId'],
          properties: { schoolYearId: idSchema },
        },
        response: {
          200: {
            type: 'object',
            required: ['items'],
            additionalProperties: false,
            properties: { items: { type: 'array', items: mandateSchema } },
          },
          400: errorResponseSchema,
          ...refusals,
        },
      },
    },
    async (request) => {
      const mandates = await app.db.mandate.findMany({
        where: { schoolYearId: request.query.schoolYearId },
        include: WITH_DETAILS,
        orderBy: [{ body: 'asc' }, { position: 'asc' }],
      });
      return { items: mandates.map(presentMandate) };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: BUREAU,
      schema: {
        summary: 'Read a mandate',
        tags: ['mandates'],
        params: idParamsSchema,
        response: { 200: mandateSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const mandate = await app.db.mandate.findUnique({
        where: { id: request.params.id },
        include: WITH_DETAILS,
      });
      if (!mandate) throw new ApiError(404, 'not_found', 'Mandate not found');
      return presentMandate(mandate);
    },
  );

  app.post<{ Body: NewMandate }>(
    '/',
    {
      config: BUREAU,
      schema: {
        summary: 'Give a person a mandate, last of its body',
        tags: ['mandates'],
        body: {
          type: 'object',
          required: ['schoolYearId', 'guardianId', 'function', 'body'],
          additionalProperties: false,
          properties: { schoolYearId: idSchema, guardianId: idSchema, ...settingsProperties },
        },
        response: {
          201: mandateSchema,
          400: errorResponseSchema,
          ...refusals,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const mandate = await createMandate(app.db, authorOf(request), trimNotes(request.body));
      return reply.code(201).send(presentMandate(mandate));
    },
  );

  app.post<{ Body: { schoolYearId: string } }>(
    '/renew',
    {
      config: BUREAU,
      schema: {
        summary: 'Carry the mandates of the previous year over to this one',
        description:
          'Leaves out ended mandates and deleted people. Display consent has to be asked again.',
        tags: ['mandates'],
        body: {
          type: 'object',
          required: ['schoolYearId'],
          additionalProperties: false,
          properties: { schoolYearId: idSchema },
        },
        response: {
          200: {
            type: 'object',
            required: ['renewed'],
            additionalProperties: false,
            properties: { renewed: { type: 'integer', description: 'Mandates created' } },
          },
          400: errorResponseSchema,
          ...refusals,
          409: errorResponseSchema,
        },
      },
    },
    async (request) => ({
      renewed: await renewMandates(app.db, authorOf(request), request.body.schoolYearId),
    }),
  );

  app.patch<WithId & { Body: Partial<MandateSettings> }>(
    '/:id',
    {
      config: BUREAU,
      schema: {
        summary: 'Change a mandate, but neither its person nor its year',
        tags: ['mandates'],
        params: idParamsSchema,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: settingsProperties,
        },
        response: { 200: mandateSchema, ...refusalsOnOne },
      },
    },
    async (request) =>
      presentMandate(
        await updateMandate(
          app.db,
          authorOf(request),
          request.params.id,
          trimNotes(request.body),
        ),
      ),
  );

  app.post<WithId & { Body: { direction: 'up' | 'down' } }>(
    '/:id/move',
    {
      config: BUREAU,
      schema: {
        summary: 'Move a mandate by one place within its body',
        tags: ['mandates'],
        params: idParamsSchema,
        body: {
          type: 'object',
          required: ['direction'],
          additionalProperties: false,
          properties: { direction: { type: 'string', enum: ['up', 'down'] } },
        },
        response: { 200: mandateSchema, ...refusalsOnOne },
      },
    },
    async (request) =>
      presentMandate(
        await moveMandate(
          app.db,
          authorOf(request),
          request.params.id,
          request.body.direction,
        ),
      ),
  );

  app.post<WithId>(
    '/:id/end',
    {
      config: BUREAU,
      schema: {
        summary: 'End a mandate now. It stays in the archive',
        tags: ['mandates'],
        params: idParamsSchema,
        response: { 200: mandateSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) =>
      presentMandate(await endMandate(app.db, authorOf(request), request.params.id)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: BUREAU,
      schema: {
        summary: 'Delete a mandate entered by mistake',
        tags: ['mandates'],
        params: idParamsSchema,
        response: {
          204: { type: 'null', description: 'Deleted' },
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await deleteMandate(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
