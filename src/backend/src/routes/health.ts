import type { FastifyInstance } from 'fastify';
import { API_VERSION } from '../version.js';

const healthResponseSchema = {
  type: 'object',
  required: ['status', 'version'],
  additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['ok'] },
    version: { type: 'string' },
  },
} as const;

const readyResponseSchema = {
  type: 'object',
  required: ['status'],
  additionalProperties: false,
  properties: { status: { type: 'string', enum: ['ready'] } },
} as const;

const unavailableResponseSchema = {
  type: 'object',
  required: ['error', 'message'],
  additionalProperties: false,
  properties: {
    error: { type: 'string', enum: ['unavailable'] },
    message: { type: 'string' },
  },
} as const;

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/health',
    {
      config: { access: 'public' },
      schema: {
        summary: 'Liveness probe',
        tags: ['system'],
        response: { 200: healthResponseSchema },
      },
    },
    () => ({ status: 'ok' as const, version: API_VERSION }),
  );

  app.get(
    '/ready',
    {
      config: { access: 'public' },
      schema: {
        summary: 'Readiness probe: the database answers',
        tags: ['system'],
        response: { 200: readyResponseSchema, 503: unavailableResponseSchema },
      },
    },
    async (request, reply) => {
      try {
        await app.db.$queryRaw`SELECT 1`;
        return { status: 'ready' as const };
      } catch (error) {
        request.log.error({ err: error }, 'Database unavailable');
        return reply
          .code(503)
          .send({ error: 'unavailable', message: 'Service temporarily unavailable' });
      }
    },
  );
}
