import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { recordAudit } from '../audit/audit.js';
import { AUTH_BASE_PATH, SIGNED_IN_PATH, SIGN_IN_PATH } from '../auth/auth.js';
import { findSignedInAccount } from '../auth/session.js';
import type { AppConfig } from '../config.js';
import { errorResponseSchema } from './errors.js';

const MAX_EMAIL_LENGTH = 254;
const MAX_PARAMETER_LENGTH = 2048;

/** Per client. Wide enough for several people behind one address. */
const CLIENT_LIMIT = { max: 20, timeWindow: '1 minute' };
/** Per e-mail address: nobody's mailbox can be flooded. */
const ADDRESS_LIMIT = { max: 5, timeWindow: '15 minutes' };

const redirectResponseSchema = { type: 'null', description: 'Redirect to the website' } as const;
const parameter = { type: 'string', maxLength: MAX_PARAMETER_LENGTH } as const;

interface AuthCall {
  method: 'GET' | 'POST';
  path: string;
  query?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
}

/**
 * The only doors to better-auth. Each call is rebuilt from validated input, with redirections
 * we choose: its other endpoints and options stay out of reach.
 */
export async function authRoutes(
  app: FastifyInstance,
  { config }: { config: AppConfig },
): Promise<void> {
  const isGoogleEnabled = Boolean(config.GOOGLE_CLIENT_ID);

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  async function callAuth(request: FastifyRequest, reply: FastifyReply, call: AuthCall) {
    const url = new URL(`${AUTH_BASE_PATH}${call.path}`, config.PUBLIC_SITE_URL);
    for (const [name, value] of Object.entries(call.query ?? {})) {
      if (value !== undefined) url.searchParams.set(name, value);
    }
    const headers = new Headers({ origin: config.PUBLIC_SITE_URL });
    if (request.headers.cookie) headers.set('cookie', request.headers.cookie);
    if (call.body) headers.set('content-type', 'application/json');

    const response = await app.auth.handler(
      new Request(url, {
        method: call.method,
        headers,
        ...(call.body && { body: JSON.stringify(call.body) }),
      }),
    );
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) reply.header('set-cookie', cookies);
    return response;
  }

  /** For the routes a browser navigates to: always ends on a page of the website. */
  async function redirectFromAuth(request: FastifyRequest, reply: FastifyReply, call: AuthCall) {
    const response = await callAuth(request, reply, call);
    const location = response.headers.get('location');
    if (location) return reply.redirect(new URL(location, config.PUBLIC_SITE_URL).href);
    request.log.error({ status: response.status }, 'Sign-in ended without a redirect');
    return reply.redirect(`${config.PUBLIC_SITE_URL}${SIGN_IN_PATH}?error=sign_in_failed`);
  }

  const checkAddressLimit = app.createRateLimit({
    ...ADDRESS_LIMIT,
    keyGenerator: (request) => (request.body as { email: string }).email,
  });

  app.get(
    '/methods',
    {
      config: { access: 'public' },
      schema: {
        summary: 'Available sign-in methods',
        tags: ['auth'],
        response: {
          200: {
            type: 'object',
            required: ['google'],
            additionalProperties: false,
            properties: { google: { type: 'boolean' } },
          },
        },
      },
    },
    () => ({ google: isGoogleEnabled }),
  );

  app.post<{ Body: { email: string } }>(
    '/sign-in/magic-link',
    {
      config: { access: 'public', rateLimit: CLIENT_LIMIT },
      schema: {
        summary: 'Ask for a sign-in link by e-mail',
        description: 'The answer is the same whether the address is known or not.',
        tags: ['auth'],
        body: {
          type: 'object',
          required: ['email'],
          additionalProperties: false,
          properties: { email: { type: 'string', format: 'email', maxLength: MAX_EMAIL_LENGTH } },
        },
        response: {
          202: {
            type: 'object',
            required: ['status'],
            additionalProperties: false,
            properties: { status: { type: 'string', enum: ['accepted'] } },
          },
          400: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
      preHandler: async (request, reply) => {
        request.body.email = request.body.email.toLowerCase();
        const limit = await checkAddressLimit(request);
        if (!limit.isAllowed && limit.isExceeded) {
          return reply
            .code(429)
            .header('retry-after', limit.ttlInSeconds)
            .send({ error: 'too_many_requests', message: 'Too many requests, retry later' });
        }
      },
    },
    async (request, reply) => {
      const response = await callAuth(request, reply, {
        method: 'POST',
        path: '/sign-in/magic-link',
        body: { email: request.body.email },
      });
      if (response.status === 400) {
        return reply.code(400).send({ error: 'invalid_email', message: 'Invalid e-mail address' });
      }
      if (!response.ok) throw new Error(`Sign-in link refused with status ${response.status}`);
      return reply.code(202).send({ status: 'accepted' });
    },
  );

  // The confirmation page posts its form here, as a browser does without JavaScript.
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_request, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(body as string)));
  });

  // A POST, from the site's own page only: another site cannot sign a visitor in to its own account.
  app.post<{ Body: { token: string } }>(
    '/magic-link/verify',
    {
      config: { access: 'public', rateLimit: CLIENT_LIMIT },
      schema: {
        summary: 'Use a sign-in link',
        tags: ['auth'],
        consumes: ['application/x-www-form-urlencoded', 'application/json'],
        body: { type: 'object', required: ['token'], properties: { token: parameter } },
        response: { 302: redirectResponseSchema, 400: errorResponseSchema },
      },
    },
    (request, reply) =>
      redirectFromAuth(request, reply, {
        method: 'GET',
        path: '/magic-link/verify',
        query: {
          token: request.body.token,
          callbackURL: SIGNED_IN_PATH,
          errorCallbackURL: SIGN_IN_PATH,
        },
      }),
  );

  if (isGoogleEnabled) {
    app.post(
      '/sign-in/google',
      {
        config: { access: 'public', rateLimit: CLIENT_LIMIT },
        schema: {
          summary: 'Start signing in with Google',
          tags: ['auth'],
          response: {
            200: {
              type: 'object',
              required: ['url'],
              additionalProperties: false,
              properties: { url: { type: 'string', description: 'Google page to open' } },
            },
          },
        },
      },
      async (request, reply) => {
        const response = await callAuth(request, reply, {
          method: 'POST',
          path: '/sign-in/social',
          body: {
            provider: 'google',
            callbackURL: SIGNED_IN_PATH,
            errorCallbackURL: SIGN_IN_PATH,
            disableRedirect: true,
          },
        });
        if (!response.ok) throw new Error(`Google sign-in refused with status ${response.status}`);
        const { url } = (await response.json()) as { url: string };
        return { url };
      },
    );

    app.get<{ Querystring: Partial<Record<'code' | 'state' | 'error' | 'iss', string>> }>(
      '/callback/google',
      {
        config: { access: 'public', rateLimit: CLIENT_LIMIT },
        schema: {
          summary: 'Return from Google',
          tags: ['auth'],
          querystring: {
            type: 'object',
            properties: { code: parameter, state: parameter, error: parameter, iss: parameter },
          },
          response: { 302: redirectResponseSchema, 400: errorResponseSchema },
        },
      },
      (request, reply) => {
        const { code, state, error, iss } = request.query;
        return redirectFromAuth(request, reply, {
          method: 'GET',
          path: '/callback/google',
          query: { code, state, error, iss },
        });
      },
    );
  }

  app.post(
    '/sign-out',
    {
      // Public: signing out twice is not an error.
      config: { access: 'public' },
      schema: {
        summary: 'Close the session',
        tags: ['auth'],
        response: { 204: { type: 'null', description: 'Signed out' } },
      },
    },
    async (request, reply) => {
      const account = await findSignedInAccount(app, request);
      if (account) {
        await recordAudit(
          app.db,
          { type: 'ACCOUNT', id: account.id },
          {
            action: 'SIGN_OUT',
            objectType: 'ACCOUNT',
            objectId: account.id,
            summary: 'Déconnexion',
          },
        );
      }
      const response = await callAuth(request, reply, {
        method: 'POST',
        path: '/sign-out',
        body: {},
      });
      if (!response.ok) throw new Error(`Sign-out refused with status ${response.status}`);
      return reply.code(204).send();
    },
  );
}
