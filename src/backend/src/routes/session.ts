import type { FastifyInstance } from 'fastify';
import { findSignedInAccount } from '../auth/session.js';
import { errorResponseSchema } from './errors.js';

const sessionResponseSchema = {
  type: 'object',
  required: ['name', 'email', 'role'],
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', enum: ['READER', 'EDITOR', 'ADMIN'] },
  },
} as const;

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/session',
    {
      schema: {
        summary: 'The signed-in account',
        tags: ['auth'],
        response: { 200: sessionResponseSchema, 401: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const account = await findSignedInAccount(app, request);
      reply.header('cache-control', 'no-store');
      if (!account) {
        return reply.code(401).send({ error: 'unauthenticated', message: 'Sign-in required' });
      }
      return account;
    },
  );
}
