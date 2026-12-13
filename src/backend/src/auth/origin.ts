import type { FastifyInstance, FastifyRequest } from 'fastify';
import { bearerOf } from './api-token.js';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * A browser never adds a token by itself, so there is nothing to forge: the access rules, which
 * refuse a token sent along with a cookie, are enough. Public routes do not look at tokens.
 */
function reliesOnToken(request: FastifyRequest): boolean {
  const { access } = request.routeOptions.config;
  return access === 'token' || (access !== 'public' && bearerOf(request) !== null);
}

/**
 * Refuses a write that does not come from our own site. With SameSite cookies, this is what
 * stops another site from acting in the name of a signed-in visitor.
 */
export function requireSiteOrigin(app: FastifyInstance, siteOrigin: string): void {
  app.addHook('onRequest', async (request, reply) => {
    if (READ_METHODS.has(request.method) || request.headers.origin === siteOrigin) return;
    if (reliesOnToken(request) || request.routeOptions.config.isWebhook === true) return;
    return reply
      .code(403)
      .send({ error: 'forbidden_origin', message: 'Request origin not allowed' });
  });
}
