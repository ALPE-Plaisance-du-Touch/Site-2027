import type { FastifyInstance } from 'fastify';
import {
  readMyAccount,
  renameMyAccount,
  setMyDisplayConsent,
  setMyPhoto,
  signOutEverywhere,
} from '../accounts/my-account.js';
import { authorOf, callerOf } from '../auth/access.js';
import { cleanPortrait } from '../content/media.js';
import { errorResponseSchema } from './errors.js';
import { fileSchema } from './public.js';
import { UPLOAD_BODY_LIMIT, acceptUploads, readUpload } from './uploads.js';

// Whoever is signed in, about themselves, by session only: no token, no scope.
const MYSELF = { access: 'READER' } as const;

const MAX_ID_LENGTH = 64;
const MAX_NAME_LENGTH = 120;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;
const text = { type: 'string' } as const;
const flag = { type: 'boolean' } as const;

export const photoSchema = { ...fileSchema, type: ['object', 'null'] } as const;

const myAccountSchema = objectOf({
  name: text,
  email: text,
  role: { type: 'string', enum: ['READER', 'EDITOR', 'ADMIN'] },
  lastLoginAt: { type: ['string', 'null'], format: 'date-time' },
  hasFamily: { ...flag, description: 'Opens « Ma famille »' },
  isBureauMember: flag,
  isTreasurer: flag,
  headOfListSchools: { type: 'array', items: objectOf({ id: text, shortName: text }) },
  mandates: {
    type: 'array',
    description: 'Not ended, of this school year or already entered for the next',
    items: objectOf({
      id: text,
      function: text,
      body: { type: 'string', enum: ['BUREAU', 'BOARD'] },
      school: { type: ['string', 'null'] },
      schoolYear: text,
      isCurrent: flag,
      displayConsent: { ...flag, description: 'The person agreed to appear on the site' },
    }),
  },
  photo: photoSchema,
});

const done = { type: 'null', description: 'Done' } as const;
const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

export async function myAccountRoutes(app: FastifyInstance): Promise<void> {
  await acceptUploads(app);
  const tags = ['my-account'];

  app.get('/', {
    config: MYSELF,
    schema: { summary: 'The signed-in account, its rights and its mandates', tags, response: { 200: myAccountSchema, ...refusals } },
  }, (request) => readMyAccount(app.db, callerOf(request)));

  app.patch<{ Body: { name: string } }>('/', {
    config: MYSELF,
    schema: {
      summary: 'Change one’s own name',
      description: 'The address and the role are changed by an administrator only.',
      tags,
      body: objectOf({ name: { type: 'string', maxLength: MAX_NAME_LENGTH, pattern: '\\S' } }),
      response: { 204: done, 400: errorResponseSchema, ...refusals },
    },
  }, async (request, reply) => {
    await renameMyAccount(app.db, authorOf(request), callerOf(request).id, request.body.name.trim());
    return reply.code(204).send();
  });

  app.put<{ Params: { id: string }; Body: { displayConsent: boolean } }>('/mandates/:id/display-consent', {
    config: MYSELF,
    schema: {
      summary: 'Agree to appear on the site for one of one’s mandates, or take it back',
      tags,
      params: objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } }),
      body: objectOf({ displayConsent: flag }),
      response: { 204: done, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema },
    },
  }, async (request, reply) => {
    await setMyDisplayConsent(app.db, authorOf(request), request.params.id, request.body.displayConsent);
    return reply.code(204).send();
  });

  app.put('/photo', {
    config: MYSELF,
    bodyLimit: UPLOAD_BODY_LIMIT,
    schema: {
      summary: 'Send one’s own photo, for « L’équipe »',
      description: 'A multipart form with one image, cut to a square. Shown with the display consent only.',
      tags,
      consumes: ['multipart/form-data'],
      response: { 204: done, 400: errorResponseSchema, ...refusals, 409: errorResponseSchema, 413: errorResponseSchema },
    },
  }, async (request, reply) => {
    const { data } = await readUpload(app, request);
    await setMyPhoto(app.db, authorOf(request), await cleanPortrait(data));
    return reply.code(204).send();
  });

  app.delete('/photo', {
    config: MYSELF,
    schema: { summary: 'Remove one’s own photo', tags, response: { 204: done, ...refusals, 409: errorResponseSchema } },
  }, async (request, reply) => {
    await setMyPhoto(app.db, authorOf(request), null);
    return reply.code(204).send();
  });

  app.post('/sign-out-everywhere', {
    config: MYSELF,
    schema: { summary: 'Close every session of one’s account, this one included', tags, response: { 204: done, ...refusals } },
  }, async (request, reply) => {
    await signOutEverywhere(app.db, authorOf(request), callerOf(request).id);
    return reply.code(204).send();
  });
}
