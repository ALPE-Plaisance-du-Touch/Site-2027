import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { magicLink } from 'better-auth/plugins';
import type { FastifyBaseLogger } from 'fastify';
import { recordAudit } from '../audit/audit.js';
import type { AppConfig } from '../config.js';
import type { Database } from '../db.js';
import { describeMailError, type Mailer } from '../mail/mailer.js';
import { keptParentOf } from '../management/my-family.js';
import { signInEmail } from '../mail/sign-in-email.js';

export const AUTH_BASE_PATH = '/api/auth';
/** Frontend pages the visitor is sent to. */
export const SIGNED_IN_PATH = '/admin';
export const SIGN_IN_PATH = '/connexion';
const CONFIRM_PATH = '/connexion/confirmer';

const LINK_VALID_MINUTES = 15;
const SESSION_SECONDS = 7 * 24 * 60 * 60;

interface AuthDependencies {
  config: AppConfig;
  db: Database;
  mailer: Mailer;
  log: FastifyBaseLogger;
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Two ways in, a link by e-mail or Google, and no way to register: accounts are created by an
 * administrator, or, for a parent, by the first use of a link sent to the address of their record
 * in a family the site still keeps. Only the endpoints declared in routes/auth.ts are reachable.
 */
export function createAuth({ config, db, mailer, log }: AuthDependencies) {
  const isActive = async (userId: string) => {
    const user = await db.user.findUnique({ where: { id: userId }, select: { disabledAt: true } });
    return user !== null && user.disabledAt === null;
  };

  return betterAuth({
    secret: config.AUTH_SECRET,
    baseURL: config.PUBLIC_SITE_URL,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: [config.PUBLIC_SITE_URL],
    database: prismaAdapter(db, { provider: 'postgresql' }),
    telemetry: { enabled: false },
    // Message only: the details better-auth attaches may hold addresses or tokens.
    logger: { log: (level, message) => log[level]({ source: 'better-auth' }, message) },
    // The limits of routes/auth.ts apply instead.
    rateLimit: { enabled: false },
    onAPIError: { errorURL: `${config.PUBLIC_SITE_URL}${SIGN_IN_PATH}` },
    advanced: {
      useSecureCookies: config.PUBLIC_SITE_URL.startsWith('https:'),
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      ipAddress: { disableIpTracking: true },
    },
    session: {
      expiresIn: SESSION_SECONDS,
      // A page being rendered by the frontend cannot set a renewed cookie.
      disableSessionRefresh: true,
    },
    user: {
      additionalFields: {
        // `input: false`: no request can ever set it.
        role: { type: 'string', required: false, input: false },
        // Set by the hook below, for a parent's first sign-in only.
        origin: { type: 'string', required: false, input: false },
        guardianId: { type: 'string', required: false, input: false },
      },
    },
    account: { updateAccountOnSignIn: false },
    socialProviders:
      config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: config.GOOGLE_CLIENT_ID,
              clientSecret: config.GOOGLE_CLIENT_SECRET,
              disableSignUp: true,
              disableIdTokenSignIn: true,
              prompt: 'select_account',
            },
          }
        : {},
    databaseHooks: {
      user: {
        create: {
          // The only account made without an administrator: a known parent's, at their first sign-in.
          before: async (user) => {
            const parent = await keptParentOf(db, user.email);
            if (!parent || parent.account) return false;
            return {
              data: {
                ...user,
                name: `${parent.firstName} ${parent.lastName}`,
                role: 'READER',
                origin: 'MEMBER_SIGN_IN',
                guardianId: parent.id,
              },
            };
          },
          after: async (user) => {
            // The parent signed in with it: the address is theirs.
            const { guardianId } = user as { guardianId?: string | null };
            if (guardianId) await db.guardian.update({ where: { id: guardianId }, data: { emailUnverified: false } });
            await recordAudit(db, { type: 'SYSTEM' }, {
              action: 'CREATE',
              objectType: 'ACCOUNT',
              objectId: user.id,
              summary: 'Compte créé à la première connexion d’un parent',
            });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (!(await isActive(session.userId))) return false;
            // better-auth writes the session itself, outside our transactions. The trace comes
            // first, and a failure here refuses the session: no sign-in goes unrecorded.
            await recordAudit(
              db,
              { type: 'ACCOUNT', id: session.userId },
              {
                action: 'SIGN_IN',
                objectType: 'ACCOUNT',
                objectId: session.userId,
                summary: 'Connexion',
              },
            );
            // Nothing uses the browser's description, so it is not kept.
            return { data: { ...session, userAgent: null } };
          },
          after: async (session) => {
            await db.user.update({
              where: { id: session.userId },
              data: { lastLoginAt: new Date() },
            });
          },
        },
      },
      account: {
        create: {
          // Google identifies the person once; we never call its API afterwards.
          before: async (account) => ({
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          }),
        },
      },
    },
    plugins: [
      magicLink({
        // A first sign-in creates an account only for a parent: see the user hook above.
        disableSignUp: false,
        storeToken: 'hashed',
        expiresIn: LINK_VALID_MINUTES * 60,
        sendMagicLink: async ({ email, token }) => {
          const user = await db.user.findUnique({
            where: { email },
            select: { email: true, disabledAt: true },
          });
          // An account, or a parent of a family still kept who has none yet.
          const address = user ? (user.disabledAt ? null : user.email) : (await keptParentOf(db, email))?.account === null ? email : null;
          if (!address) return;

          const link = `${config.PUBLIC_SITE_URL}${CONFIRM_PATH}?token=${encodeURIComponent(token)}`;
          // Not awaited: the answer must take the same time whether the address is known or not.
          void mailer.send(signInEmail(address, link, LINK_VALID_MINUTES)).catch((error) => {
            log.error({ mail: describeMailError(error) }, 'Sign-in e-mail not delivered');
          });
        },
      }),
    ],
  });
}
