import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance } from 'fastify';
import { authorOf, callerOf } from '../auth/access.js';
import { ApiError } from '../errors.js';
import {
  addMyChild,
  addMyParent,
  parentToInvite,
  readMyFamily,
  removeMyChild,
  updateMyChild,
  updateMyParent,
  type ChildChange,
  type ParentChange,
} from '../management/my-family.js';
import { errorResponseSchema } from './errors.js';

// A parent of the family, by session only: no token, no scope.
const PARENTS = { access: 'FAMILY' } as const;

/** Per invited address, as for a sign-in link asked for: nobody's mailbox can be flooded. */
const INVITE_LIMIT = { max: 5, timeWindow: '15 minutes' };

const MAX_ID_LENGTH = 64;
const MAX_NAME_LENGTH = 80;
const MAX_TEXT_LENGTH = 120;
const LEVELS = ['PS', 'MS', 'GS', 'CP', 'CE1', 'CE2', 'CM1', 'CM2', 'SIXIEME', 'CINQUIEME', 'QUATRIEME', 'TROISIEME', 'SECONDE', 'PREMIERE', 'TERMINALE'] as const;
const FORUM = ['TO_CONTACT', 'CONTACTED', 'SPEAKS', 'DECLINED'] as const;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties, required: string[] = Object.keys(properties)) =>
  ({ type: 'object', required, additionalProperties: false, properties }) as const;
const optional = { type: ['string', 'null'] } as const;
const text = (maxLength: number) => ({ type: 'string', maxLength, pattern: '\\S' }) as const;

const parentInput = {
  firstName: text(MAX_NAME_LENGTH),
  lastName: text(MAX_NAME_LENGTH),
  email: { type: ['string', 'null'], format: 'email', maxLength: 254 },
  phone: { type: ['string', 'null'], maxLength: 30 },
  occupation: { type: ['string', 'null'], maxLength: MAX_TEXT_LENGTH },
  careersForum: { type: ['string', 'null'], enum: [...FORUM, null] },
} as const;

const childInput = {
  schoolId: { type: ['string', 'null'], maxLength: MAX_ID_LENGTH },
  otherSchool: { type: ['string', 'null'], maxLength: MAX_TEXT_LENGTH },
  level: { type: ['string', 'null'], enum: [...LEVELS, null] },
} as const;

const familySchema = objectOf({
  id: { type: 'string' },
  name: { type: 'string' },
  membership: objectOf({
    schoolYear: { type: 'string', description: 'The year families join today' },
    quality: { type: 'string', enum: ['MEMBER', 'TO_RENEW', 'NON_MEMBER'] },
    state: { type: 'string', enum: ['VALIDATED', 'PENDING', 'NONE'], description: 'For that year; never an amount' },
  }),
  guardians: {
    type: 'array',
    items: objectOf({
      id: { type: 'string' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
      email: optional,
      phone: optional,
      occupation: optional,
      careersForum: { type: ['string', 'null'], enum: [...FORUM, null] },
      rank: { type: 'string', enum: ['FIRST', 'SECOND'] },
      isLinkedToAccount: { type: 'boolean', description: 'Its address signs in: it changes through the association' },
    }),
  },
  children: {
    type: 'array',
    items: objectOf({
      id: { type: 'string' },
      rank: { type: 'integer' },
      otherSchool: optional,
      level: { type: ['string', 'null'], enum: [...LEVELS, null] },
      school: { ...objectOf({ id: { type: 'string' }, shortName: { type: 'string' } }), type: ['object', 'null'] },
    }),
  },
  membersChannelUrl: { ...optional, description: 'The members’ group, for a member family only' },
  keptUntil: { type: 'string', format: 'date', description: 'Until when the site keeps the record, if the family does not join again' },
});

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const onWrite = { 400: errorResponseSchema, ...refusals, 404: errorResponseSchema, 409: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });

export async function myFamilyRoutes(app: FastifyInstance): Promise<void> {
  const familyOf = (request: Parameters<typeof callerOf>[0]) => {
    const { familyId } = callerOf(request);
    if (!familyId) throw new ApiError(403, 'forbidden', 'Not allowed for this account');
    return familyId;
  };
  const checkInviteLimit = app.createRateLimit({
    ...INVITE_LIMIT,
    keyGenerator: (request) => `invite:${(request as { invited?: string }).invited ?? ''}`,
  });
  const tags = ['my-family'];

  app.get('/', {
    config: PARENTS,
    schema: { summary: 'The signed-in parent’s family', tags, response: { 200: familySchema, ...refusals } },
  }, (request) => readMyFamily(app.db, familyOf(request)));

  app.patch<{ Params: { id: string }; Body: ParentChange }>('/guardians/:id', {
    config: PARENTS,
    schema: {
      summary: 'Correct a parent of one’s family',
      description: 'An address that signs in is changed by the association only.',
      tags,
      params: idParams,
      body: { ...objectOf(parentInput, []), minProperties: 1 },
      response: { 200: familySchema, ...onWrite },
    },
  }, async (request) => {
    const familyId = familyOf(request);
    await updateMyParent(app.db, authorOf(request), familyId, request.params.id, request.body);
    return readMyFamily(app.db, familyId);
  });

  app.post<{ Body: Required<Pick<ParentChange, 'firstName' | 'lastName'>> & ParentChange }>('/guardians', {
    config: PARENTS,
    schema: { summary: 'Add parent 2', tags, body: objectOf(parentInput, ['firstName', 'lastName']), response: { 201: familySchema, ...onWrite } },
  }, async (request, reply) => {
    const familyId = familyOf(request);
    await addMyParent(app.db, authorOf(request), familyId, request.body);
    return reply.code(201).send(await readMyFamily(app.db, familyId));
  });

  app.post<{ Params: { id: string } }>('/guardians/:id/invite', {
    config: PARENTS,
    schema: {
      summary: 'Send the other parent a sign-in link to « Ma famille »',
      tags,
      params: idParams,
      response: { 202: objectOf({ status: { type: 'string' } }), ...onWrite, 429: errorResponseSchema },
    },
  }, async (request, reply) => {
    const familyId = familyOf(request);
    if (callerOf(request).guardianId === request.params.id) throw new ApiError(409, 'self', 'Invite the other parent');
    const email = await parentToInvite(app.db, familyId, request.params.id);
    const limit = await checkInviteLimit(Object.assign(request, { invited: email }));
    if (!limit.isAllowed && limit.isExceeded) {
      return reply
        .code(429)
        .header('retry-after', limit.ttlInSeconds)
        .send({ error: 'too_many_requests', message: 'Too many requests, retry later' });
    }
    await app.auth.api.signInMagicLink({ body: { email }, headers: fromNodeHeaders(request.headers) });
    return reply.code(202).send({ status: 'accepted' });
  });

  app.post<{ Body: ChildChange }>('/children', {
    config: PARENTS,
    schema: { summary: 'Add a child: a school of the list or one typed, and a level', tags, body: objectOf(childInput, []), response: { 201: familySchema, ...onWrite } },
  }, async (request, reply) => {
    const familyId = familyOf(request);
    await addMyChild(app.db, authorOf(request), familyId, request.body);
    return reply.code(201).send(await readMyFamily(app.db, familyId));
  });

  app.patch<{ Params: { id: string }; Body: ChildChange }>('/children/:id', {
    config: PARENTS,
    schema: { summary: 'Change a child’s school or level', tags, params: idParams, body: { ...objectOf(childInput, []), minProperties: 1 }, response: { 200: familySchema, ...onWrite } },
  }, async (request) => {
    const familyId = familyOf(request);
    await updateMyChild(app.db, authorOf(request), familyId, request.params.id, request.body);
    return readMyFamily(app.db, familyId);
  });

  app.delete<{ Params: { id: string } }>('/children/:id', {
    config: PARENTS,
    schema: { summary: 'Take a child out of the family', tags, params: idParams, response: { 200: familySchema, ...refusals, 404: errorResponseSchema } },
  }, async (request) => {
    const familyId = familyOf(request);
    await removeMyChild(app.db, authorOf(request), familyId, request.params.id);
    return readMyFamily(app.db, familyId);
  });
}
