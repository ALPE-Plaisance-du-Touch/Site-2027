import type { FastifyInstance } from 'fastify';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses a write that does not come from our own site. With SameSite cookies, this is what
 * stops another site from acting in the name of a signed-in visitor.
 */
export function requireSiteOrigin(app: FastifyInstance, siteOrigin: string): void {
  app.addHook('onRequest', async (request, reply) => {
    if (READ_METHODS.has(request.method) || request.headers.origin === siteOrigin) return;
    return reply
      .code(403)
      .send({ error: 'forbidden_origin', message: 'Request origin not allowed' });
  });
}
