import type { FastifyInstance } from 'fastify';
import { callerOf } from '../auth/access.js';
import { errorResponseSchema } from './errors.js';

const sessionResponseSchema = {
  type: 'object',
  required: ['name', 'email', 'role', 'guardianId', 'isBureauMember', 'isTreasurer', 'headOfListSchoolIds', 'familyId'],
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', enum: ['READER', 'EDITOR', 'ADMIN'] },
    guardianId: {
      type: ['string', 'null'],
      description: 'The person this account belongs to, as linked by an administrator',
    },
    isBureauMember: {
      type: 'boolean',
      description: 'Holds a mandate of the bureau, in force this school year',
    },
    isTreasurer: {
      type: 'boolean',
      description: 'Treasurer or deputy treasurer this school year: memberships and families',
    },
    headOfListSchoolIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'The schools whose ALPE list this person heads this school year',
    },
    familyId: { type: ['string', 'null'], description: 'The family of this person: « Ma famille »' },
  },
} as const;

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/session',
    {
      config: { access: 'READER' },
      schema: {
        summary: 'The signed-in account',
        tags: ['auth'],
        response: { 200: sessionResponseSchema, 401: errorResponseSchema },
      },
    },
    async (request) => callerOf(request),
  );
}
