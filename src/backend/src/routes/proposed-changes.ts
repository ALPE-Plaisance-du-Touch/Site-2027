import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import type { Prisma, ProposedChangeState } from '../generated/prisma/client.js';
import { CHANGE_DECIDERS, CHANGE_DETAIL, decideChange, listChanges } from '../management/proposed-changes.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageResponseSchema, pageWindow, type PageQuery } from './pagination.js';

const READ = { access: CHANGE_DECIDERS, scope: 'management:read' } as const;
const WRITE = { access: CHANGE_DECIDERS, scope: 'management:write' } as const;

const MAX_ID_LENGTH = 64;
const STATES = ['PENDING', 'ACCEPTED', 'REFUSED'] as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const nullable = (schema: Record<string, unknown>) => ({ ...schema, type: ['object', 'null'] });

const changeSchema = objectOf({
  id: { type: 'string' },
  field: { type: 'string', enum: ['firstName', 'lastName', 'phone', 'occupation'] },
  currentValue: { type: ['string', 'null'] },
  proposedValue: { type: 'string' },
  state: { type: 'string', enum: STATES },
  createdAt: { type: 'string', format: 'date-time' },
  decidedAt: { type: ['string', 'null'], format: 'date-time' },
  decidedBy: nullable(objectOf({ id: { type: 'string' }, name: { type: 'string' } })),
  membership: nullable(objectOf({ id: { type: 'string' }, firstYear: { type: 'integer' } })),
  guardian: objectOf({
    id: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    rank: { type: ['string', 'null'], enum: ['FIRST', 'SECOND', null] },
    family: nullable(objectOf({ id: { type: 'string' }, name: { type: 'string' } })),
  }),
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });

type Change = Prisma.ProposedChangeGetPayload<{ select: typeof CHANGE_DETAIL }>;

const present = ({ createdAt, decidedAt, membership, ...change }: Change) => ({
  ...change,
  createdAt: createdAt.toISOString(),
  decidedAt: decidedAt?.toISOString() ?? null,
  membership: membership && { id: membership.id, firstYear: membership.schoolYear.firstYear },
});

export async function proposedChangeRoutes(app: FastifyInstance): Promise<void> {
  const readOne = async (id: string) => {
    const change = await app.db.proposedChange.findUnique({ where: { id }, select: CHANGE_DETAIL });
    if (!change) throw new ApiError(404, 'not_found', 'Proposed change not found');
    return present(change);
  };

  app.get<{ Querystring: PageQuery & { state?: ProposedChangeState } }>(
    '/',
    {
      config: READ,
      schema: {
        summary: 'The differences memberships brought to parents’ records, to accept or refuse',
        description: 'Waiting ones by default, oldest first; decided ones, newest first.',
        tags: ['families'],
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { state: { type: 'string', enum: STATES, default: 'PENDING' }, ...pageQueryProperties },
        },
        response: { 200: pageResponseSchema(changeSchema), 400: errorResponseSchema, ...refusals },
      },
    },
    async (request) => {
      const { state = 'PENDING', page, pageSize } = request.query;
      const { items, total } = await listChanges(app.db, state, pageWindow({ page, pageSize }));
      return { items: items.map(present), total, page, pageSize };
    },
  );

  for (const [path, isAccepted] of [['accept', true], ['refuse', false]] as const) {
    app.post<{ Params: { id: string } }>(
      `/:id/${path}`,
      {
        config: WRITE,
        schema: {
          summary: isAccepted ? 'Accept a proposed change: its value replaces the current one' : 'Refuse a proposed change',
          tags: ['families'],
          params: idParams,
          response: { 200: changeSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema },
        },
      },
      async (request) => {
        await decideChange(app.db, authorOf(request), request.params.id, isAccepted);
        return readOne(request.params.id);
      },
    );
  }
}
