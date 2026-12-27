import Fastify, { type FastifyError, type FastifyInstance, type FastifyRequest } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import { enforceAccess } from './auth/access.js';
import { AUTH_BASE_PATH, createAuth, type Auth } from './auth/auth.js';
import { requireSiteOrigin } from './auth/origin.js';
import { trustProxyHops } from './client-address.js';
import type { AppConfig } from './config.js';
import { createDatabase } from './db.js';
import { loggerOptions, type LogStream } from './logging.js';
import { createBackground, type Background } from './helloasso/queue.js';
import { reconciliationJob } from './helloasso/reconciliation.js';
import type { Job } from './jobs/jobs.js';
import { archiveJob } from './management/annual-archive.js';
import { duplicatesJob } from './management/merge.js';
import { retentionJob } from './retention/retention.js';
import { createSmtpMailer, type Mailer } from './mail/mailer.js';
import { collectCatalog } from './mcp/catalog.js';
import { accountRoutes } from './routes/accounts.js';
import { apiTokenRoutes } from './routes/api-tokens.js';
import { auditLogRoutes } from './routes/audit-log.js';
import { authRoutes } from './routes/auth.js';
import { contactMessageRoutes, contactRoutes } from './routes/contact.js';
import { familyRoutes } from './routes/families.js';
import { membershipRoutes } from './routes/memberships.js';
import { proposedChangeRoutes } from './routes/proposed-changes.js';
import { duplicateRoutes } from './routes/duplicates.js';
import { electionRoutes } from './routes/elections.js';
import { channelRoutes } from './routes/channels.js';
import { attendanceRoutes } from './routes/attendance.js';
import { annualArchiveRoutes } from './routes/annual-archives.js';
import { myAccountRoutes } from './routes/my-account.js';
import { myFamilyRoutes } from './routes/my-family.js';
import { helloAssoRoutes } from './routes/helloasso.js';
import { guardianRoutes } from './routes/guardians.js';
import { healthRoutes } from './routes/health.js';
import { mandateRoutes } from './routes/mandates.js';
import { mcpRoutes } from './routes/mcp.js';
import { contentActionRoutes } from './routes/content-actions.js';
import { eventRoutes } from './routes/events.js';
import { mediaRoutes } from './routes/media.js';
import { newsRoutes } from './routes/news.js';
import { pageRoutes } from './routes/pages.js';
import { placeRoutes } from './routes/places.js';
import { redirectRoutes } from './routes/redirects.js';
import { publicRoutes } from './routes/public.js';
import { schoolYearRoutes } from './routes/school-years.js';
import { schoolRoutes } from './routes/schools.js';
import { sessionRoutes } from './routes/session.js';
import { settingsRoutes } from './routes/settings.js';
import { API_VERSION } from './version.js';

const RATE_LIMIT_WINDOW = '1 minute';
/** How many more calls a signed-in session makes than a visitor. */
const SIGNED_IN_BUDGET_FACTOR = 10;
/** How many more files than calls a visitor reads: a school shares one address, a page has many images. */
const FILES_BUDGET_FACTOR = 10;
const MAX_BODY_BYTES = 1024 * 1024;
const HSTS_MAX_AGE_SECONDS = 63_072_000;
const INTERNAL_ERROR_STATUS = 500;

declare module 'fastify' {
  interface FastifyInstance {
    auth: Auth;
    /** Work that goes on after its answer: wait for it with `idle()`. */
    background: Background;
    /** The scheduled jobs, started by the entry point only: tests run them by hand. */
    jobs: Job[];
  }
}

/** What tests replace to observe the application from outside. */
export interface AppOverrides {
  mailer?: Mailer;
  logStream?: LogStream;
}

export async function buildApp(
  config: AppConfig,
  overrides: AppOverrides = {},
): Promise<FastifyInstance> {
  const isProduction = config.NODE_ENV === 'production';

  const app = Fastify({
    logger: loggerOptions(config, overrides.logStream),
    trustProxy: trustProxyHops(config.TRUST_PROXY_HOPS),
    bodyLimit: MAX_BODY_BYTES,
  });

  const db = createDatabase(config.DATABASE_URL, (error) =>
    app.log.error({ err: error }, 'Idle database connection lost'),
  );
  const mailer = overrides.mailer ?? createSmtpMailer(config);
  app.decorate('db', db);
  const background = createBackground((error) =>
    app.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'Background work failed'),
  );
  app.decorate('background', background);
  const helloAsso = { db, mailer, log: app.log, siteUrl: config.PUBLIC_SITE_URL };
  app.decorate('jobs', [retentionJob(db), reconciliationJob(helloAsso, config), duplicatesJob(helloAsso), archiveJob(db)]);
  app.decorate('auth', createAuth({ config, db, mailer, log: app.log }));
  app.addHook('onClose', async () => {
    await background.idle();
    await db.$disconnect();
  });

  // The API only ever answers with JSON, so nothing may be loaded, framed or embedded from it.
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    hsts: isProduction
      ? { maxAge: HSTS_MAX_AGE_SECONDS, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });

  // Per client address, except a signed-in session, counted on its own with a wider budget: each
  // page of the administration makes several calls. The access hook, which runs first, has found
  // its account; a token stays counted by address. Files count apart, so that images never use up
  // the calls that pages need.
  const sessionOf = (request: FastifyRequest) => (request.account && !request.apiToken ? request.account.id : null);
  await app.register(rateLimit, {
    max: (request) => {
      if (sessionOf(request)) return config.RATE_LIMIT_MAX * SIGNED_IN_BUDGET_FACTOR;
      return request.routeOptions.config.isFile ? config.RATE_LIMIT_MAX * FILES_BUDGET_FACTOR : config.RATE_LIMIT_MAX;
    },
    keyGenerator: (request) => {
      const account = sessionOf(request);
      if (account) return `account:${account}`;
      return request.routeOptions.config.isFile ? `files:${request.ip}` : request.ip;
    },
    timeWindow: RATE_LIMIT_WINDOW,
  });

  requireSiteOrigin(app, config.PUBLIC_SITE_URL);
  enforceAccess(app);
  const catalog = collectCatalog(app);

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'ALPE Plaisance du Touch API',
        description: 'REST API of the ALPE website.',
        version: API_VERSION,
      },
      servers: [{ url: config.PUBLIC_SITE_URL }],
    },
  });

  app.setNotFoundHandler((_request, reply) => {
    void reply.code(404).send({ error: 'not_found', message: 'Resource not found' });
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.statusCode ?? INTERNAL_ERROR_STATUS;
    if (status >= INTERNAL_ERROR_STATUS) {
      // Internal details stay in the logs; the client gets a generic message.
      request.log.error({ err: error }, 'Unhandled error');
      void reply.code(INTERNAL_ERROR_STATUS).send({
        error: 'internal_error',
        message: 'Internal server error',
      });
      return;
    }
    void reply.code(status).send({
      error: error.code ?? 'bad_request',
      message: error.message,
    });
  });

  await app.register(healthRoutes, { prefix: '/api', config });
  await app.register(authRoutes, { prefix: AUTH_BASE_PATH, config });
  await app.register(sessionRoutes, { prefix: '/api' });
  await app.register(accountRoutes, { prefix: '/api/accounts' });
  await app.register(auditLogRoutes, { prefix: '/api/audit-log' });
  await app.register(apiTokenRoutes, { prefix: '/api/api-tokens' });
  await app.register(schoolYearRoutes, { prefix: '/api/school-years' });
  await app.register(schoolRoutes, { prefix: '/api/schools' });
  await app.register(guardianRoutes, { prefix: '/api/guardians' });
  await app.register(familyRoutes, { prefix: '/api/families' });
  await app.register(membershipRoutes, { prefix: '/api/memberships', config, mailer });
  await app.register(proposedChangeRoutes, { prefix: '/api/proposed-changes' });
  await app.register(duplicateRoutes, { prefix: '/api/duplicates', config, mailer });
  await app.register(electionRoutes, { prefix: '/api/elections' });
  await app.register(channelRoutes, { prefix: '/api/channels' });
  await app.register(attendanceRoutes, { prefix: '/api/attendance' });
  await app.register(annualArchiveRoutes, { prefix: '/api/archives' });
  await app.register(myAccountRoutes, { prefix: '/api/my-account' });
  await app.register(myFamilyRoutes, { prefix: '/api/my-family' });
  await app.register(helloAssoRoutes, { prefix: '/api/helloasso', config, mailer, background });
  await app.register(mandateRoutes, { prefix: '/api/mandates' });
  await app.register(mediaRoutes, { prefix: '/api/media' });
  await app.register(pageRoutes, { prefix: '/api/pages' });
  await app.register(contentActionRoutes, { prefix: '/api/actions' });
  await app.register(newsRoutes, { prefix: '/api/news' });
  await app.register(placeRoutes, { prefix: '/api/places' });
  await app.register(eventRoutes, { prefix: '/api/events' });
  await app.register(redirectRoutes, { prefix: '/api/redirects' });
  await app.register(publicRoutes, { prefix: '/api/public', config });
  await app.register(contactRoutes, { prefix: '/api/contact', config, mailer });
  await app.register(contactMessageRoutes, { prefix: '/api/contact-messages' });
  await app.register(settingsRoutes, { prefix: '/api/settings' });
  await app.register(mcpRoutes, { prefix: '/api/mcp', catalog });

  app.get('/api/openapi.json', { config: { access: 'public' }, schema: { hide: true } }, () =>
    app.swagger(),
  );

  return app;
}
