import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  FAMILY_MANAGERS,
  addChild,
  addParent,
  createFamily,
  deleteFamily,
  readFamily,
  removeChild,
  removeParent,
  updateChild,
  updateFamily,
  updateParent,
  whereFamilySearch,
  type ChildInput,
  type FamilyInput,
  type PersonInput,
} from '../management/families.js';
import { standingOf } from '../management/memberships.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const READ = { access: FAMILY_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: FAMILY_MANAGERS, scope: 'management:write' } as const;

const MAX_ID_LENGTH = 64;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHONE_LENGTH = 30;
const MAX_TEXT_LENGTH = 120;
const MAX_NOTES_LENGTH = 5000;

const LEVELS = [
  'PS', 'MS', 'GS', 'CP', 'CE1', 'CE2', 'CM1', 'CM2',
  'SIXIEME', 'CINQUIEME', 'QUATRIEME', 'TROISIEME', 'SECONDE', 'PREMIERE', 'TERMINALE',
] as const;
const FORUM = ['TO_CONTACT', 'CONTACTED', 'SPEAKS', 'DECLINED'] as const;

// At least one character that is not a space.
const text = (maxLength: number) => ({ type: 'string', maxLength, pattern: '\\S' }) as const;
const optionalText = (maxLength: number) => ({ type: ['string', 'null'], maxLength }) as const;

export const familyInput = {
  name: { ...text(MAX_NAME_LENGTH), description: 'Usually the last name of parent 1' },
  notes: { ...optionalText(MAX_NOTES_LENGTH), description: 'Internal: never shown to the family' },
} as const;

export const personInput = {
  firstName: text(MAX_NAME_LENGTH),
  lastName: text(MAX_NAME_LENGTH),
  email: { type: ['string', 'null'], format: 'email', maxLength: MAX_EMAIL_LENGTH },
  phone: { ...optionalText(MAX_PHONE_LENGTH), description: 'As typed: stored as +33612345678' },
  occupation: { ...optionalText(MAX_TEXT_LENGTH), description: 'For the careers forum' },
  careersForum: { type: ['string', 'null'], enum: [...FORUM, null] },
} as const;

const childInput = {
  schoolId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH },
  otherSchool: { ...optionalText(MAX_TEXT_LENGTH), description: 'A school not in the list, typed in full' },
  level: { type: ['string', 'null'], enum: [...LEVELS, null] },
} as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const optional = { type: ['string', 'null'] } as const;

const parentSchema = objectOf({
  id: { type: 'string' },
  firstName: { type: 'string' },
  lastName: { type: 'string' },
  email: optional,
  phone: { ...optional, description: 'Like +33612345678' },
  occupation: optional,
  careersForum: { type: ['string', 'null'], enum: [...FORUM, null] },
  channelInvitedAt: { type: ['string', 'null'], format: 'date-time' },
  rank: { type: 'string', enum: ['FIRST', 'SECOND'] },
  isLinkedToAccount: { type: 'boolean' },
});

const childSchema = objectOf({
  id: { type: 'string' },
  rank: { type: 'integer' },
  school: { ...objectOf({ id: { type: 'string' }, shortName: { type: 'string' }, type: { type: 'string' } }), type: ['object', 'null'] },
  otherSchool: { ...optional, description: 'Typed in full: to handle' },
  level: { type: ['string', 'null'], enum: [...LEVELS, null] },
});

const familyMembershipSchema = objectOf({
  id: { type: 'string' },
  firstYear: { type: 'integer' },
  joinedAt: { type: 'string', format: 'date-time' },
  status: { type: 'string', enum: ['PENDING', 'VALIDATED', 'REFUNDED', 'CANCELLED'] },
  paymentMeans: { type: 'string', enum: ['CARD', 'CHEQUE', 'CASH'] },
  feeCents: { type: 'integer' },
  donationCents: { type: 'integer' },
  paymentReceivedAt: { type: ['string', 'null'], format: 'date-time' },
  origin: { type: 'string', enum: ['HELLOASSO', 'WORDPRESS', 'MANUAL'] },
});

const familySchema = objectOf({
  id: { type: 'string' },
  name: { type: 'string' },
  notes: optional,
  createdAt: { type: 'string', format: 'date-time' },
  guardians: { type: 'array', items: parentSchema },
  children: { type: 'array', items: childSchema },
  memberships: { type: 'array', items: familyMembershipSchema, description: 'Newest first' },
  quality: {
    type: 'string',
    enum: ['MEMBER', 'TO_RENEW', 'NON_MEMBER'],
    description: 'Today, in Paris: a member, to renew during September, or not a member',
  },
  path: {
    type: ['string', 'null'],
    enum: ['NEW', 'REJOINED', 'RETURNING', 'NOT_REJOINED', 'FORMER', null],
    description: 'For the year families join today; null when it never joined',
  },
});

const summarySchema = objectOf({
  id: { type: 'string' },
  name: { type: 'string' },
  guardians: {
    type: 'array',
    items: objectOf({ id: { type: 'string' }, firstName: { type: 'string' }, lastName: { type: 'string' } }),
  },
  children: { type: 'integer' },
});

const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });
const parentParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH }, guardianId: { type: 'string', maxLength: MAX_ID_LENGTH } });
const childParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH }, childId: { type: 'string', maxLength: MAX_ID_LENGTH } });

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const onWrite = { 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema } as const;

type WithId = { Params: { id: string } };
type Detail = Awaited<ReturnType<typeof readFamily>>;

function present({ guardians, memberships, ...family }: Detail) {
  return {
    ...family,
    ...standingOf(memberships),
    memberships: memberships.map(({ schoolYear, joinedAt, paymentReceivedAt, ...membership }) => ({
      ...membership,
      firstYear: schoolYear.firstYear,
      joinedAt: joinedAt.toISOString(),
      paymentReceivedAt: paymentReceivedAt?.toISOString() ?? null,
    })),
    createdAt: family.createdAt.toISOString(),
    guardians: guardians.map(({ account, channelInvitedAt, rank, ...guardian }) => ({
      ...guardian,
      rank: rank ?? 'FIRST',
      channelInvitedAt: channelInvitedAt?.toISOString() ?? null,
      isLinkedToAccount: account !== null,
    })),
  };
}

const trimmed = <Input extends object>(input: Input): Input =>
  Object.fromEntries(Object.entries(input).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as Input;

export async function familyRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: PageQuery & { search?: string } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'Find families by their name, or a parent’s name, e-mail or phone',
        tags: ['families'],
        querystring: {
          type: 'object',
          properties: { search: { type: 'string', maxLength: MAX_NAME_LENGTH }, ...pageQueryProperties },
        },
        response: { 200: pageResponseSchema(summarySchema), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => {
      const { search = '', page, pageSize } = request.query;
      const where = whereFamilySearch(search.trim());
      const [families, total] = await Promise.all([
        app.db.family.findMany({
          where,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
          select: {
            id: true,
            name: true,
            guardians: { orderBy: { rank: 'asc' }, select: { id: true, firstName: true, lastName: true } },
            _count: { select: { children: true } },
          },
        }),
        app.db.family.count({ where }),
      ]);
      return {
        items: families.map(({ _count, ...family }) => ({ ...family, children: _count.children })),
        total,
        page,
        pageSize,
      };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'Read a family: its parents, children and memberships, and what it is to the association today',
        tags: ['families'],
        params: idParams,
        response: { 200: familySchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => present(await readFamily(app.db, request.params.id)),
  );

  app.post<{ Body: FamilyInput & { parent?: PersonInput } }>(
    '/',
    {
      config: WRITE,
      schema: {
        summary: 'Create a family, with its parent 1 if given',
        tags: ['families'],
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: {
            ...familyInput,
            parent: { type: 'object', required: ['firstName', 'lastName'], additionalProperties: false, properties: personInput },
          },
        },
        response: { 201: familySchema, ...onWrite },
      },
    },
    async (request, reply) => {
      const { parent, ...family } = request.body;
      const created = await createFamily(app.db, authorOf(request), trimmed(family), parent && trimmed(parent));
      return reply.code(201).send(present(await readFamily(app.db, created.id)));
    },
  );

  app.patch<WithId & { Body: Partial<FamilyInput> }>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Rename a family or change its notes',
        tags: ['families'],
        params: idParams,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: familyInput },
        response: { 200: familySchema, ...onWrite },
      },
    },
    async (request) => {
      await updateFamily(app.db, authorOf(request), request.params.id, trimmed(request.body));
      return present(await readFamily(app.db, request.params.id));
    },
  );

  app.delete<WithId>(
    '/:id',
    {
      config: WRITE,
      schema: {
        summary: 'Delete a family and its children; its parents stay known, without a family',
        description: 'A family with memberships is kept: 409 `has_memberships`.',
        tags: ['families'],
        params: idParams,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      await deleteFamily(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );

  app.post<WithId & { Body: { guardianId: string } | PersonInput }>(
    '/:id/guardians',
    {
      config: WRITE,
      schema: {
        summary: 'Add a parent: a person already known, or a new one. Two at most',
        tags: ['families'],
        params: idParams,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { guardianId: { type: 'string', maxLength: MAX_ID_LENGTH }, ...personInput },
          oneOf: [{ required: ['guardianId'] }, { required: ['firstName', 'lastName'] }],
        },
        response: { 201: familySchema, ...onWrite },
      },
    },
    async (request, reply) => {
      const body = request.body;
      await addParent(app.db, authorOf(request), request.params.id, 'guardianId' in body ? body : trimmed(body));
      return reply.code(201).send(present(await readFamily(app.db, request.params.id)));
    },
  );

  app.patch<{ Params: { id: string; guardianId: string }; Body: Partial<PersonInput> }>(
    '/:id/guardians/:guardianId',
    {
      config: WRITE,
      schema: {
        summary: 'Change a parent’s details',
        description: 'The name and the address of a person linked to an account change by an administrator only.',
        tags: ['families'],
        params: parentParams,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: personInput },
        response: { 200: familySchema, ...onWrite },
      },
    },
    async (request) => {
      const { id, guardianId } = request.params;
      await updateParent(app.db, authorOf(request), id, guardianId, trimmed(request.body));
      return present(await readFamily(app.db, id));
    },
  );

  app.delete<{ Params: { id: string; guardianId: string } }>(
    '/:id/guardians/:guardianId',
    {
      config: WRITE,
      schema: {
        summary: 'Take a parent out of the family; the person stays known',
        tags: ['families'],
        params: parentParams,
        response: { 200: familySchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const { id, guardianId } = request.params;
      await removeParent(app.db, authorOf(request), id, guardianId);
      return present(await readFamily(app.db, id));
    },
  );

  app.post<WithId & { Body: ChildInput }>(
    '/:id/children',
    {
      config: WRITE,
      schema: {
        summary: 'Add a child: a school of the list or one typed in full, and a level',
        tags: ['families'],
        params: idParams,
        body: { type: 'object', additionalProperties: false, properties: childInput },
        response: { 201: familySchema, ...onWrite },
      },
    },
    async (request, reply) => {
      await addChild(app.db, authorOf(request), request.params.id, request.body);
      return reply.code(201).send(present(await readFamily(app.db, request.params.id)));
    },
  );

  app.patch<{ Params: { id: string; childId: string }; Body: ChildInput }>(
    '/:id/children/:childId',
    {
      config: WRITE,
      schema: {
        summary: 'Change a child’s school or level',
        tags: ['families'],
        params: childParams,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: childInput },
        response: { 200: familySchema, ...onWrite },
      },
    },
    async (request) => {
      const { id, childId } = request.params;
      await updateChild(app.db, authorOf(request), id, childId, request.body);
      return present(await readFamily(app.db, id));
    },
  );

  app.delete<{ Params: { id: string; childId: string } }>(
    '/:id/children/:childId',
    {
      config: WRITE,
      schema: {
        summary: 'Take a child out of the family; the next ones move up a rank',
        tags: ['families'],
        params: childParams,
        response: { 200: familySchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const { id, childId } = request.params;
      await removeChild(app.db, authorOf(request), id, childId);
      return present(await readFamily(app.db, id));
    },
  );
}
