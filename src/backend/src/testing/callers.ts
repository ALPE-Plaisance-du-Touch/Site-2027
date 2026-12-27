import type { FastifyInstance, InjectOptions } from 'fastify';
import type { Scope } from '../auth/scopes.js';
import type { GoverningBody, MandateFunction, MediaKind, Prisma, Role } from '../generated/prisma/client.js';
import { currentFirstYear } from '../reference/school-years.js';
import { MemoryMailer, SITE_ORIGIN, buildTestApp, resetDatabase } from './test-app.js';

export interface TestContext {
  app: FastifyInstance;
  mailer: MemoryMailer;
}

/** The real application on an empty database. */
export async function startEmpty(env: Record<string, string> = {}): Promise<TestContext> {
  const mailer = new MemoryMailer();
  const app = await buildTestApp(env, { mailer });
  await resetDatabase(app.db);
  return { app, mailer };
}

/** Writes an account straight to the database; its identifier is the start of its address. */
export function insertAccount(
  { app }: TestContext,
  id: string,
  role: Role,
  fields: Partial<Prisma.UserCreateInput> = {},
) {
  return app.db.user.create({
    data: {
      id,
      name: `Personne ${id}`,
      email: `${id}@example.org`,
      emailVerified: true,
      role,
      origin: 'ADMINISTRATOR',
      ...fields,
    },
  });
}

/**
 * A reader whose account is linked to a person of the current bureau. Account, person and mandate
 * share the identifier.
 */
export function insertBureauMember(context: TestContext, id: string): Promise<void> {
  return insertMandateHolder(context, id, { function: 'SECRETARY', body: 'BUREAU' });
}

/**
 * A reader whose account is linked to a person holding this mandate, of the current year unless
 * another is given. Account, person and mandate share the identifier.
 */
export async function insertMandateHolder(
  context: TestContext,
  id: string,
  mandate: { function: MandateFunction; body: GoverningBody },
  firstYear = currentFirstYear(),
): Promise<void> {
  const { db } = context.app;
  const year = await db.schoolYear.upsert({
    where: { firstYear },
    create: { id: firstYear === currentFirstYear() ? 'current-year' : `year-${firstYear}`, firstYear },
    update: {},
  });
  await db.guardian.create({
    data: {
      id,
      firstName: 'Personne',
      lastName: id,
      mandates: {
        create: {
          id,
          schoolYearId: year.id,
          ...mandate,
          position: (await db.mandate.count()) + 1,
        },
      },
    },
  });
  await insertAccount(context, id, 'READER', { guardian: { connect: { id } } });
}

/** Signs in through the e-mail link and returns the cookie a browser would send. */
export async function signIn({ app, mailer }: TestContext, email: string): Promise<string> {
  await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/magic-link',
    headers: { origin: SITE_ORIGIN },
    payload: { email },
  });
  const token = /token=(\w+)/.exec(mailer.sent.at(-1)?.text ?? '')?.[1] ?? '';
  const opened = await app.inject({
    method: 'POST',
    url: '/api/auth/magic-link/verify',
    headers: { origin: SITE_ORIGIN },
    payload: { token },
  });
  return opened.cookies
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
    .join('; ');
}

/** Calls the API as the website would, with or without a session. */
export function call({ app }: TestContext, cookie: string | null, request: InjectOptions) {
  return app.inject({
    ...request,
    headers: { origin: SITE_ORIGIN, ...(cookie && { cookie }), ...request.headers },
  });
}

/** Creates a token as a signed-in administrator would. */
export async function createToken(
  context: TestContext,
  cookie: string,
  scopes: Scope[],
): Promise<{ id: string; token: string }> {
  const response = await call(context, cookie, {
    method: 'POST',
    url: '/api/api-tokens',
    payload: { label: 'Essai', scopes, expiresInDays: 30 },
  });
  return response.json();
}

/** Calls the API as a program would: a token, no cookie, no origin. */
export function callWithToken({ app }: TestContext, token: string, request: InjectOptions) {
  return app.inject({
    ...request,
    headers: { authorization: `Bearer ${token}`, ...request.headers },
  });
}

const INSERTED: Record<MediaKind, [extension: string, contentType: string]> = {
  IMAGE: ['png', 'image/png'],
  DOCUMENT: ['pdf', 'application/pdf'],
  AUDIO: ['mp3', 'audio/mpeg'],
};

/** A file of the library, written straight to the database: its bytes do not matter here. */
export function insertMedia(
  { app }: TestContext,
  id: string,
  { kind = 'IMAGE', altText = null }: { kind?: MediaKind; altText?: string | null } = {},
) {
  return app.db.media.create({
    data: {
      id,
      kind,
      altText,
      fileName: `${id}.${INSERTED[kind][0]}`,
      contentType: INSERTED[kind][1],
      size: 1,
      data: new Uint8Array([1]),
    },
  });
}
