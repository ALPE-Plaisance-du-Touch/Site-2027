import { createMcpHandler } from '@modelcontextprotocol/server';
import type { FastifyInstance } from 'fastify';
import { callerOf } from '../auth/access.js';
import { bearerOf } from '../auth/api-token.js';
import type { CatalogRoute } from '../mcp/catalog.js';
import { buildMcpServer } from '../mcp/server.js';
import { errorResponseSchema } from './errors.js';

// What the protocol reads, and nothing else: the token stays out of the library.
const PROTOCOL_HEADERS = /^(accept|content-type|mcp-.+)$/;

const messageSchema = { type: 'object', additionalProperties: true } as const;

/**
 * The MCP endpoint. Stateless: each message gets a server built for its token, so nothing can
 * leak from one agent to another.
 */
export async function mcpRoutes(
  app: FastifyInstance,
  { catalog }: { catalog: CatalogRoute[] },
): Promise<void> {
  app.post(
    '/',
    {
      config: { access: 'token' },
      schema: {
        summary: 'Model Context Protocol endpoint, for AI agents',
        description: 'Streamable HTTP, stateless. Requires an API token.',
        tags: ['mcp'],
        // One message at a time: current versions of the protocol have no batches.
        body: messageSchema,
        response: {
          200: messageSchema,
          202: { type: 'null', description: 'Notification accepted' },
          400: messageSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { apiToken } = request;
      const secret = bearerOf(request);
      if (!apiToken || !secret) throw new Error('MCP called without an API token');
      const caller = { token: apiToken, account: callerOf(request), secret, address: request.ip };

      const handler = createMcpHandler(() => buildMcpServer(app, catalog, caller), {
        // Nothing to subscribe to, and an open stream would outlive the token.
        maxSubscriptions: 0,
        // The name only: messages may quote what the agent sent.
        onerror: (error) => request.log.warn({ error: error.name }, 'MCP message refused'),
      });
      const headers = new Headers();
      for (const [name, value] of Object.entries(request.headers)) {
        if (typeof value === 'string' && PROTOCOL_HEADERS.test(name)) headers.set(name, value);
      }
      return reply.send(
        await handler.fetch(new Request('http://internal.invalid/', { method: 'POST', headers }), {
          parsedBody: request.body,
        }),
      );
    },
  );

  // No stream to open and no session to end: a client that tries must be told 405.
  app.route({
    method: ['GET', 'PUT', 'PATCH', 'DELETE'],
    url: '/',
    config: { access: 'token' },
    schema: { hide: true, response: { 405: errorResponseSchema } },
    handler: (_request, reply) =>
      reply
        .code(405)
        .header('allow', 'POST')
        .send({ error: 'method_not_allowed', message: 'Only POST is allowed' }),
  });
}
