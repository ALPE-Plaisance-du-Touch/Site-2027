import type { FastifyInstance } from 'fastify';
import { authorOf, callerOf, ownSchoolsOnly } from '../auth/access.js';
import {
  ALL_LISTS,
  ELECTION_MANAGERS,
  addCandidate,
  candidatesToRemind,
  createList,
  deleteList,
  listLists,
  readList,
  removeCandidate,
  updateCandidate,
  updateList,
  type CandidateInput,
  type ListInput,
} from '../management/elections.js';
import { FAMILY_MANAGERS } from '../management/families.js';
import { currentFirstYear } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';

const READ = { access: ELECTION_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: ELECTION_MANAGERS, scope: 'management:write' } as const;

const MAX_ID_LENGTH = 64;
const MAX_NAME_LENGTH = 80;
const MAX_NOTES_LENGTH = 5000;
const MAX_EMAIL_LENGTH = 254;
const MAX_ADDRESSES = 10;
// Far beyond the parents registered at any school.
const MAX_COUNT = 100_000;

const SHOWN = ['NOTHING', 'HEAD_OF_LIST', 'FULL_LIST'] as const;
const FORMATS = ['FULL', 'INITIAL'] as const;
const ROLES = ['HEAD_OF_LIST', 'CANDIDATE'] as const;
const RESULTS = ['NOT_ELECTED', 'TITULAR', 'SUBSTITUTE'] as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;
const optional = { type: ['string', 'null'] } as const;
const count = { type: ['integer', 'null'], minimum: 0, maximum: MAX_COUNT } as const;
const text = (maxLength: number) => ({ type: 'string', maxLength, pattern: '\\S' }) as const;

const listInput = {
  registered: count,
  voters: count,
  blankOrInvalid: count,
  seats: count,
  seatsAlpe: count,
  seatsFcpe: count,
  seatsPeep: count,
  seatsOther: count,
  turnoutPercent: { type: ['number', 'null'], minimum: 0, maximum: 100, description: 'Typed when the registered and voters are not known' },
  notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
  shown: { type: 'string', enum: SHOWN, description: 'What the school’s public page shows of the list’s people' },
  nameFormat: { type: 'string', enum: FORMATS, description: 'FULL: « Camille MARTIN »; INITIAL: « Camille M. »' },
  contactEmails: {
    type: 'array',
    maxItems: MAX_ADDRESSES,
    items: { type: 'string', format: 'email', maxLength: MAX_EMAIL_LENGTH },
    description: 'Where the contact form’s messages about the school go',
  },
} as const;

const candidateInput = {
  firstName: text(MAX_NAME_LENGTH),
  lastName: text(MAX_NAME_LENGTH),
  role: { type: 'string', enum: ROLES },
  result: { type: ['string', 'null'], enum: [...RESULTS, null] },
  guardianId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH, description: 'The person, when known to the management' },
  notes: { type: ['string', 'null'], maxLength: MAX_NOTES_LENGTH },
} as const;

const candidateSchema = objectOf({
  id: { type: 'string' },
  firstName: { type: 'string' },
  lastName: { type: 'string' },
  role: { type: 'string', enum: ROLES },
  result: { type: ['string', 'null'], enum: [...RESULTS, null] },
  notes: optional,
  position: { type: 'integer' },
  feeStatus: { type: 'string', enum: ['UP_TO_DATE', 'TO_REMIND', 'UNKNOWN'], description: 'From the family’s member quality' },
  guardian: {
    ...objectOf({
      id: { type: 'string' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
      family: { ...objectOf({ id: { type: 'string' }, name: { type: 'string' } }), type: ['object', 'null'] },
    }),
    type: ['object', 'null'],
  },
});

const schoolSchema = objectOf({
  id: { type: 'string' },
  shortName: { type: 'string' },
  fullName: { type: 'string' },
  slug: { type: 'string' },
  type: { type: 'string' },
  town: { type: 'string' },
});

const nullableNumber = { type: ['number', 'null'] } as const;

const listSchema = objectOf({
  id: { type: 'string' },
  firstYear: { type: 'integer' },
  school: schoolSchema,
  ...listInput,
  updatedAt: { type: 'string', format: 'date-time' },
  candidates: { type: 'array', items: candidateSchema },
  expressed: { ...nullableNumber, description: 'Voters less blank or invalid ballots' },
  turnout: { ...nullableNumber, description: 'In percent: computed, or typed' },
  candidateCount: { type: 'integer' },
  toRemind: { type: 'integer', description: 'Candidates whose family has not paid this year' },
  missingTitulars: { ...nullableNumber, description: 'ALPE seats without a titular candidate' },
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const onWrite = { 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });
const candidateParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH }, candidateId: { type: 'string', maxLength: MAX_ID_LENGTH } });
const yearQuery = { year: { type: 'integer', minimum: 2000, maximum: 2100, description: 'The year in progress when left out' } } as const;

type WithId = { Params: { id: string } };

const trimmedCandidate = <Input extends Partial<CandidateInput>>(input: Input): Input => ({
  ...input,
  ...(input.firstName !== undefined && { firstName: input.firstName.trim() }),
  ...(input.lastName !== undefined && { lastName: input.lastName.trim() }),
  ...(input.notes !== undefined && { notes: input.notes?.trim() || null }),
});

export async function electionRoutes(app: FastifyInstance): Promise<void> {
  const schoolsOf = (request: Parameters<typeof callerOf>[0]) => ownSchoolsOnly(callerOf(request), ALL_LISTS);

  app.get<{ Querystring: { year?: number } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'The ALPE lists of a year, by school',
        description: 'A head of list sees its own only.',
        tags: ['elections'],
        querystring: { type: 'object', additionalProperties: false, properties: yearQuery },
        response: { 200: objectOf({ items: { type: 'array', items: listSchema } }), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => ({ items: await listLists(app.db, request.query.year ?? currentFirstYear(), schoolsOf(request)) }),
  );

  app.get<{ Querystring: { year?: number } }>(
    '/reminders',
    {
      config: { access: FAMILY_MANAGERS, scope: 'management:read' },
      schema: {
        summary: 'The candidates of a year whose family has not paid',
        tags: ['elections'],
        querystring: { type: 'object', additionalProperties: false, properties: yearQuery },
        response: {
          200: objectOf({
            items: {
              type: 'array',
              items: { ...candidateSchema, required: [...candidateSchema.required, 'list'], properties: { ...candidateSchema.properties, list: objectOf({ id: { type: 'string' }, school: schoolSchema }) } },
            },
          }),
          400: errorResponseSchema,
          ...refusals,
        },
      },
    },
    async (request) => ({ items: await candidatesToRemind(app.db, request.query.year ?? currentFirstYear()) }),
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'A list: its results, its publication and its candidates',
        tags: ['elections'],
        params: idParams,
        response: { 200: listSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) => readList(app.db, request.params.id, schoolsOf(request)),
  );

  app.post<{ Body: { schoolId: string; firstYear: number } }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create the ALPE list of a school for a year',
        description: 'By the bureau. One list per school and year.',
        tags: ['elections'],
        body: {
          type: 'object',
          required: ['schoolId', 'firstYear'],
          additionalProperties: false,
          properties: { schoolId: { type: 'string', maxLength: MAX_ID_LENGTH }, firstYear: yearQuery.year },
        },
        response: { 201: listSchema, ...onWrite },
      },
    },
    async (request, reply) => {
      const list = await createList(app.db, authorOf(request), request.body);
      return reply.code(201).send(await readList(app.db, list.id, null));
    },
  );

  app.patch<WithId & { Body: ListInput }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Enter a list’s results, its publication or its addresses',
        tags: ['elections'],
        params: idParams,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: listInput },
        response: { 200: listSchema, ...onWrite },
      },
    },
    async (request) => {
      const { notes, contactEmails, ...input } = request.body;
      await updateList(app.db, authorOf(request), request.params.id, {
        ...input,
        ...(notes !== undefined && { notes: notes?.trim() || null }),
        ...(contactEmails !== undefined && { contactEmails: [...new Set(contactEmails.map((email) => email.trim().toLowerCase()))] }),
      });
      return readList(app.db, request.params.id, schoolsOf(request));
    },
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a list and its candidates',
        description: 'By the bureau.',
        tags: ['elections'],
        params: idParams,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      await deleteList(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );

  app.post<WithId & { Body: CandidateInput }>(
    '/:id/candidates',
    {
      config: WRITE,
      schema: {
        summary: 'Add a candidate, at the end of the list',
        tags: ['elections'],
        params: idParams,
        body: { type: 'object', required: ['firstName', 'lastName'], additionalProperties: false, properties: candidateInput },
        response: { 201: listSchema, ...onWrite },
      },
    },
    async (request, reply) => {
      await addCandidate(app.db, authorOf(request), request.params.id, trimmedCandidate(request.body));
      return reply.code(201).send(await readList(app.db, request.params.id, schoolsOf(request)));
    },
  );

  app.patch<{ Params: { id: string; candidateId: string }; Body: Partial<CandidateInput> }>(
    '/:id/candidates/:candidateId',
    {
      config: WRITE,
      schema: {
        summary: 'Change a candidate: name, role, result, person linked',
        tags: ['elections'],
        params: candidateParams,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: candidateInput },
        response: { 200: listSchema, ...onWrite },
      },
    },
    async (request) => {
      const { id, candidateId } = request.params;
      await updateCandidate(app.db, authorOf(request), id, candidateId, trimmedCandidate(request.body));
      return readList(app.db, id, schoolsOf(request));
    },
  );

  app.delete<{ Params: { id: string; candidateId: string } }>(
    '/:id/candidates/:candidateId',
    {
      config: WRITE,
      schema: {
        summary: 'Take a candidate off the list; the next ones move up',
        tags: ['elections'],
        params: candidateParams,
        response: { 200: listSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const { id, candidateId } = request.params;
      await removeCandidate(app.db, authorOf(request), id, candidateId);
      return readList(app.db, id, schoolsOf(request));
    },
  );
}
