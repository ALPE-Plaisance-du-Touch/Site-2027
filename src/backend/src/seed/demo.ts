import { randomUUID } from 'node:crypto';
import { loadConfig, type AppConfig } from '../config.js';
import type { Database } from '../db.js';
import type { Role } from '../generated/prisma/client.js';
import { runSeed } from './run.js';

// example.org belongs to nobody: an e-mail sent there by mistake reaches no one.
const DEMO_ACCOUNTS: { email: string; name: string; role: Role; disabled?: true }[] = [
  { email: 'admin@example.org', name: 'Camille Démo', role: 'ADMIN' },
  { email: 'editeur@example.org', name: 'Sacha Démo', role: 'EDITOR' },
  { email: 'lecteur@example.org', name: 'Alix Démo', role: 'READER' },
  { email: 'desactive@example.org', name: 'Lou Démo', role: 'EDITOR', disabled: true },
];

/** Creates the demonstration accounts that are missing, and leaves the others as they are. */
export async function seedDemoAccounts(db: Database, config: AppConfig): Promise<number> {
  if (!config.DEMO_DATA) throw new Error('Demonstration data requires DEMO_DATA=true');

  const { count } = await db.user.createMany({
    data: DEMO_ACCOUNTS.map(({ disabled, ...account }) => ({
      ...account,
      id: randomUUID(),
      emailVerified: true,
      origin: 'ADMINISTRATOR' as const,
      disabledAt: disabled ? new Date() : null,
    })),
    skipDuplicates: true,
  });
  return count;
}

if (import.meta.main) {
  const config = loadConfig();
  await runSeed(config, async (db) => {
    const created = await seedDemoAccounts(db, config);
    return `Demonstration accounts created: ${created}.`;
  });
}
