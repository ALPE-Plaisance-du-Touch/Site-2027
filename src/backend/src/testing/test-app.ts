import type { FastifyInstance } from 'fastify';
import { inject } from 'vitest';
import { buildApp, type AppOverrides } from '../app.js';
import { loadConfig, type AppConfig } from '../config.js';
import type { Database } from '../db.js';
import type { Email, Mailer } from '../mail/mailer.js';

// High enough for a whole test file; the rate limit has its own tests.
const RATE_LIMIT_MAX = '1000';

export const SITE_ORIGIN = 'http://localhost:3000';

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: inject('databaseUrl'),
    PUBLIC_SITE_URL: SITE_ORIGIN,
    RATE_LIMIT_MAX,
    AUTH_SECRET: 'kT9vQ2xLw7RbZ4nYc8JmH3sDf6GpA5eU',
    SMTP_HOST: '127.0.0.1',
    MAIL_FROM: 'test@example.org',
    ...overrides,
  });
}

/** Keeps the e-mails instead of sending them. */
export class MemoryMailer implements Mailer {
  readonly sent: Email[] = [];

  async send(email: Email): Promise<void> {
    this.sent.push(email);
  }
}

/** The real application on the test database. The caller closes it. */
export function buildTestApp(
  env: Record<string, string> = {},
  overrides: AppOverrides = {},
): Promise<FastifyInstance> {
  return buildApp(testConfig(env), { mailer: new MemoryMailer(), ...overrides });
}

/** Empties every table. Refuses any database that is not a test one. */
export async function resetDatabase(db: Database): Promise<void> {
  const [current] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!current?.name.endsWith('_test')) {
    throw new Error('Refusing to empty a database that is not a test database');
  }
  const tables = await db.$queryRaw<{ name: string }[]>`
    SELECT quote_ident(tablename) AS name FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map(({ name }) => name).join(', ')} CASCADE`);
}
