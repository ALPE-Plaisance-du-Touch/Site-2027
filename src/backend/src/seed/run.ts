import type { AppConfig } from '../config.js';
import { createDatabase, type Database } from '../db.js';

/** Runs a seed from the command line and prints its outcome. */
export async function runSeed(
  config: AppConfig,
  seed: (db: Database) => Promise<string>,
): Promise<void> {
  const db = createDatabase(config.DATABASE_URL, () => console.error('Database connection lost'));
  try {
    console.log(await seed(db));
  } finally {
    await db.$disconnect();
  }
}
