import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from './generated/prisma/client.js';

const CONNECTION_TIMEOUT_MS = 5_000;

export type Database = PrismaClient;

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
  }
}

/** Whether the database refused a deletion because something still refers to the row. */
export function isStillReferenced(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

/** Connections open on first use, so the application starts even when the database is down. */
export function createDatabase(url: string, onConnectionLost: (error: Error) => void): Database {
  const adapter = new PrismaPg(
    { connectionString: url, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS },
    { onPoolError: onConnectionLost },
  );
  // Minimal errors: the detailed format quotes the values of the query.
  return new PrismaClient({ adapter, errorFormat: 'minimal' });
}
