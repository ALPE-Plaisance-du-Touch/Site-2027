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

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/health',
    {
      schema: {
        summary: 'Liveness probe',
        tags: ['system'],
        response: { 200: healthResponseSchema },
      },
    },
    () => ({ status: 'ok' as const, version: API_VERSION }),
  );
}
