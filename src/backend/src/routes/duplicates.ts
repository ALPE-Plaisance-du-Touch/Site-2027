import type { FastifyInstance } from 'fastify';
import { authorOf, requireMigration } from '../auth/access.js';
import type { AppConfig } from '../config.js';
import { ApiError } from '../errors.js';
import type { DuplicateState, Prisma } from '../generated/prisma/client.js';
import type { Mailer } from '../mail/mailer.js';
import { DUPLICATE_DECIDERS, detectAndMerge, dismissGroup, mergeGroup, previewMerge, recordDismissed, type MergeDecision } from '../management/merge.js';
import type { MembershipServices } from '../management/memberships.js';
import { errorResponseSchema } from './errors.js';
import { familyInput, personInput } from './families.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const READ = { access: DUPLICATE_DECIDERS, scope: 'management:read' } as const;
const WRITE = { access: DUPLICATE_DECIDERS, scope: 'management:write' } as const;
const MIGRATION = { access: DUPLICATE_DECIDERS, scope: 'import:write' } as const;
const MAX_RECORDS = 20;

const MAX_ID_LENGTH = 64;
const VIEWS = { 'to-decide': ['PENDING', 'FAILED'], merged: ['MERGED'], dismissed: ['DISMISSED'] } as const satisfies Record<string, DuplicateState[]>;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;
const optional = { type: ['string', 'null'] } as const;
const nullable = (schema: Record<string, unknown>) => ({ ...schema, type: ['object', 'null'] });

const groupProperties = {
  id: { type: 'string' },
  strength: { type: 'string', enum: ['STRONG', 'NAME_ONLY'] },
  criteria: { type: 'array', items: { type: 'string', enum: ['EMAIL', 'PHONE', 'NAME'] } },
  isAcrossFamilies: { type: 'boolean' },
  hasSeveralFirstNames: { type: 'boolean', description: 'A record without a first name may link two people' },
  proposedKeepId: optional,
  state: { type: 'string', enum: ['PENDING', 'MERGED', 'DISMISSED', 'FAILED'] },
  detectedAt: { type: 'string', format: 'date-time' },
  decidedAt: { type: ['string', 'null'], format: 'date-time' },
  decidedBy: nullable(objectOf({ id: { type: 'string' }, name: { type: 'string' } })),
  result: { ...optional, description: 'Identifiers only: what was kept and removed, or why it was not merged' },
  guardianIds: { type: 'array', items: { type: 'string' } },
} as const;

const recordSchema = objectOf({
  id: { type: 'string' },
  firstName: { type: 'string' },
  lastName: { type: 'string' },
  email: optional,
  phone: optional,
  occupation: optional,
  createdAt: { type: 'string', format: 'date-time' },
  isLinkedToAccount: { type: 'boolean' },
  mandates: { type: 'integer' },
  family: nullable(objectOf({ id: { type: 'string' }, name: { type: 'string' }, memberships: { type: 'integer' } })),
});

const groupSchema = objectOf(groupProperties);
const detailSchema = objectOf({ ...groupProperties, records: { type: 'array', items: recordSchema, description: 'Those that still exist' } });
const choices = { type: 'array', items: { type: 'string' } } as const;
const previewSchema = objectOf({
  keepId: { type: 'string' },
  person: objectOf({
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    email: optional,
    phone: optional,
    occupation: optional,
    careersForum: optional,
  }),
  choices: {
    ...objectOf({ firstName: choices, lastName: choices, email: choices, phone: choices, occupation: choices, careersForum: choices }),
    description: 'Every value found in the group for each field, that of the record kept first',
  },
  isLinkedToAccount: { type: 'boolean', description: 'Then only an administrator may change the name and the address' },
  mandates: { type: 'integer' },
  attendances: { type: 'integer' },
  removedRecords: { type: 'integer' },
  family: nullable(
    objectOf({
      id: { type: 'string' },
      name: { type: 'string' },
      names: choices,
      notes: optional,
      removedFamilies: { type: 'integer' },
      otherParents: { type: 'array', items: objectOf({ id: { type: 'string' }, firstName: { type: 'string' }, lastName: { type: 'string' } }) },
      children: { type: 'array', items: objectOf({ school: optional, otherSchool: optional, level: optional }) },
      memberships: { type: 'array', items: objectOf({ id: { type: 'string' }, status: { type: 'string' }, firstYear: { type: 'integer' } }) },
    }),
  ),
  fingerprint: { type: 'string', description: 'To send with the merge: refused if anything shown here has changed since' },
});
const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });

const GROUP = {
  id: true,
  strength: true,
  criteria: true,
  isAcrossFamilies: true,
  hasSeveralFirstNames: true,
  proposedKeepId: true,
  state: true,
  detectedAt: true,
  decidedAt: true,
  decidedBy: { select: { id: true, name: true } },
  result: true,
  guardianIds: true,
} as const satisfies Prisma.DuplicateGroupSelect;

type Group = Prisma.DuplicateGroupGetPayload<{ select: typeof GROUP }>;

const present = ({ detectedAt, decidedAt, ...group }: Group) => ({
  ...group,
  detectedAt: detectedAt.toISOString(),
  decidedAt: decidedAt?.toISOString() ?? null,
});

export async function duplicateRoutes(app: FastifyInstance, { config, mailer }: { config: AppConfig; mailer: Mailer }): Promise<void> {
  const services = (log: MembershipServices['log']): MembershipServices => ({ db: app.db, mailer, log, siteUrl: config.PUBLIC_SITE_URL });

  async function readDetail(id: string) {
    const group = await app.db.duplicateGroup.findUnique({ where: { id }, select: GROUP });
    if (!group) throw new ApiError(404, 'not_found', 'Duplicate group not found');
    const records = await app.db.guardian.findMany({
      where: { id: { in: group.guardianIds } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        occupation: true,
        createdAt: true,
        account: { select: { id: true } },
        _count: { select: { mandates: true } },
        family: { select: { id: true, name: true, _count: { select: { memberships: true } } } },
      },
    });
    return {
      ...present(group),
      records: records.map(({ account, _count, family, createdAt, ...record }) => ({
        ...record,
        createdAt: createdAt.toISOString(),
        isLinkedToAccount: account !== null,
        mandates: _count.mandates,
        family: family && { id: family.id, name: family.name, memberships: family._count.memberships },
      })),
    };
  }

  app.get<{ Querystring: PageQuery & { view?: keyof typeof VIEWS } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'Groups of records that probably name the same person',
        description: '`to-decide` holds the groups waiting and those whose merge was refused.',
        tags: ['families'],
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { view: { type: 'string', enum: Object.keys(VIEWS), default: 'to-decide' }, ...pageQueryProperties },
        },
        response: { 200: pageResponseSchema(groupSchema), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => {
      const { view = 'to-decide', page, pageSize } = request.query;
      const where = { state: { in: [...VIEWS[view]] } };
      const [items, total] = await Promise.all([
        app.db.duplicateGroup.findMany({
          where,
          orderBy: view === 'to-decide' ? [{ detectedAt: 'asc' }, { id: 'asc' }] : [{ decidedAt: 'desc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
          select: GROUP,
        }),
        app.db.duplicateGroup.count({ where }),
      ]);
      return { items: items.map(present), total, page, pageSize };
    },
  );

  app.post<{ Body: { guardianIds: string[] } }>(
    '/dismissed',
    {
      config: MIGRATION,
      schema: {
        summary: 'Record records judged to be different people in the former tool',
        description: 'Migration only (`import:write`). Stored as a group dismissed, never proposed nor merged again. 201 when recorded, 200 when it already was.',
        tags: ['families'],
        body: objectOf({
          guardianIds: { type: 'array', minItems: 2, maxItems: MAX_RECORDS, items: { type: 'string', maxLength: MAX_ID_LENGTH } },
        }),
        response: { 200: detailSchema, 201: detailSchema, 400: errorResponseSchema, ...refusals, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      requireMigration(request, 'Dismissed records');
      const { id, created } = await recordDismissed(app.db, authorOf(request), request.body.guardianIds);
      return reply.code(created ? 201 : 200).send(await readDetail(id));
    },
  );

  app.get<{ Params: { id: string } }>(
    '/:id',
    {
      config: READ,
      schema: {
        summary: 'A group, with its records side by side',
        tags: ['families'],
        params: idParams,
        response: { 200: detailSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    (request) => readDetail(request.params.id),
  );

  app.post(
    '/detect',
    {
      config: WRITE,
      schema: {
        summary: 'Look for duplicates now, and merge the obvious ones',
        description: 'Strong groups of one first name are merged at once; the others wait for a decision. Runs every day as well.',
        tags: ['families'],
        response: { 200: objectOf({ created: { type: 'integer' }, merged: { type: 'integer' }, failed: { type: 'integer' } }), ...refusals },
      },
    },
    (request) => detectAndMerge(services(request.log), authorOf(request)),
  );

  app.get<{ Params: { id: string }; Querystring: { keepId?: string } }>(
    '/:id/preview',
    {
      config: READ,
      schema: {
        summary: 'The record a merge would give, without merging',
        description: 'The record proposed is kept unless `keepId` names another of the group. Refused (409) for the reasons a merge is.',
        tags: ['families'],
        params: idParams,
        querystring: { type: 'object', additionalProperties: false, properties: { keepId: { type: 'string', maxLength: MAX_ID_LENGTH } } },
        response: { 200: previewSchema, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    (request) => previewMerge(app.db, request.params.id, request.query.keepId),
  );

  app.post<{ Params: { id: string }; Body: MergeDecision }>(
    '/:id/merge',
    {
      config: WRITE,
      schema: {
        summary: 'Merge a group into one record',
        description: 'The record proposed is kept unless `keepId` names another of the group. `person` and `family` replace fields of the final record. Refused (409) when two records hold an account, when the family kept would have more than two parents, or when the preview named by `fingerprint` is out of date.',
        tags: ['families'],
        params: idParams,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            keepId: { type: 'string', maxLength: MAX_ID_LENGTH },
            person: { type: 'object', additionalProperties: false, properties: personInput },
            family: { type: 'object', additionalProperties: false, properties: familyInput },
            fingerprint: { type: 'string', maxLength: MAX_ID_LENGTH },
          },
        },
        response: { 200: detailSchema, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    async (request) => {
      await mergeGroup(services(request.log), authorOf(request), request.params.id, request.body ?? {});
      return readDetail(request.params.id);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/:id/dismiss',
    {
      config: WRITE,
      schema: {
        summary: 'Judge the records to be different people: never proposed again together',
        tags: ['families'],
        params: idParams,
        response: { 200: detailSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    async (request) => {
      await dismissGroup(app.db, authorOf(request), request.params.id);
      return readDetail(request.params.id);
    },
  );
}
