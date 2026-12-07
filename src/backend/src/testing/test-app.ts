import type { FastifyInstance } from 'fastify';
import { inject } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig, type AppConfig } from '../config.js';
import type { Database } from '../db.js';

// High enough for a whole test file; the rate limit has its own tests.
const RATE_LIMIT_MAX = '1000';

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: inject('databaseUrl'),
    RATE_LIMIT_MAX,
    ...overrides,
  });
}

/** The real application on the test database. The caller closes it. */
export function buildTestApp(overrides: Record<string, string> = {}): Promise<FastifyInstance> {
  return buildApp(testConfig(overrides));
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
