import type { FastifyInstance } from 'fastify';
import { callerOf } from '../auth/access.js';
import { errorResponseSchema } from './errors.js';

const sessionResponseSchema = {
  type: 'object',
  required: ['name', 'email', 'role', 'isBureauMember'],
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', enum: ['READER', 'EDITOR', 'ADMIN'] },
    isBureauMember: {
      type: 'boolean',
      description: 'Holds a mandate of the bureau, in force this school year',
    },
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
