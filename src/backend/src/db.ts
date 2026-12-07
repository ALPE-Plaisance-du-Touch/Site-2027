import { PrismaPg } from '@prisma/adapter-pg';
import type { FastifyBaseLogger } from 'fastify';
import { PrismaClient } from './generated/prisma/client.js';

const CONNECTION_TIMEOUT_MS = 5_000;

export type Database = PrismaClient;

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
  }
}

/** Connections open on first use, so the application starts even when the database is down. */
export function createDatabase(url: string, log: FastifyBaseLogger): Database {
  const adapter = new PrismaPg(
    { connectionString: url, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS },
    { onPoolError: (error) => log.error({ err: error }, 'Idle database connection lost') },
  );
  return new PrismaClient({ adapter });
}
