import { randomUUID } from 'node:crypto';
import { loadConfig } from '../config.js';
import type { Database } from '../db.js';
import { runSeed } from './run.js';

/**
 * Opens an empty environment: makes `email` an administrator when no active one exists.
 * Otherwise does nothing, so it can run at every start.
 */
export async function ensureFirstAdmin(db: Database, email: string): Promise<boolean> {
  const administrators = await db.user.count({ where: { role: 'ADMIN', disabledAt: null } });
  if (administrators > 0) return false;

  const address = email.toLowerCase();
  await db.user.upsert({
    where: { email: address },
    create: {
      id: randomUUID(),
      name: 'Administrateur',
      email: address,
      // There is no password to take over, and Google only links a verified address.
      emailVerified: true,
      role: 'ADMIN',
      origin: 'ADMINISTRATOR',
    },
    update: { role: 'ADMIN', disabledAt: null },
  });
  return true;
}

if (import.meta.main) {
  const config = loadConfig();
  await runSeed(config, async (db) => {
    if (!config.FIRST_ADMIN_EMAIL) return 'FIRST_ADMIN_EMAIL is not set: nothing to do.';
    return (await ensureFirstAdmin(db, config.FIRST_ADMIN_EMAIL))
      ? 'First administrator created.'
      : 'An administrator already exists: nothing to do.';
  });
}
