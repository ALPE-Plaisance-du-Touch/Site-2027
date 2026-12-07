import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import type { TestProject } from 'vitest/node';

const DEFAULT_TEST_DATABASE_URL = 'postgresql://alpe:alpe@127.0.0.1:5433/alpe_test';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Creates the test database if needed and brings it to the current schema. */
export default function setup(project: TestProject): void {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;

  // The tests empty the tables: never let them near another database.
  if (!new URL(databaseUrl).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in "_test"');
  }

  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    });
  } catch (error) {
    const { stderr } = error as { stderr?: Buffer };
    throw new Error(
      `The test database is not available. Is PostgreSQL running (\`pnpm db:up\` at the root)?\n${stderr?.toString() ?? ''}`,
      { cause: error },
    );
  }

  project.provide('databaseUrl', databaseUrl);
}
