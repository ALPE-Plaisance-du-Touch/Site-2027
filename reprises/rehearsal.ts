// A database of its own for rehearsing a migration on this computer, apart from `alpe`, which
// holds the demonstration data. Usage, from reprises/: `pnpm rehearsal create` or `drop`.
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REHEARSAL_DATABASE = 'alpe_reprise';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BACKEND = fileURLToPath(new URL('../src/backend', import.meta.url));
const COMPOSE = ['compose', '-f', 'docker-compose.local.yml'];

/** The address of the rehearsal database in the PostgreSQL of `pnpm db:up`. */
export function rehearsalUrl(port = process.env.DB_PORT ?? '5433'): string {
  return `postgresql://alpe:alpe@127.0.0.1:${port}/${REHEARSAL_DATABASE}`;
}

/** Only the rehearsal database is ever dropped, whatever the command line says. */
export function droppable(name: string): string {
  if (name !== REHEARSAL_DATABASE) {
    throw new Error(`only ${REHEARSAL_DATABASE} can be dropped, not ${name}`);
  }
  return name;
}

function create(): void {
  const env = { ...process.env, DATABASE_URL: rehearsalUrl(), DEMO_DATA: 'false' };
  // `migrate deploy` creates the database when it is missing, and applies every migration.
  // One fixed command line each: pnpm is a script on Windows, which only a shell starts.
  execSync('pnpm exec prisma migrate deploy', { cwd: BACKEND, env, stdio: 'inherit' });
  // The first administrator, from FIRST_ADMIN_EMAIL of src/backend/.env; no demonstration data.
  execSync('pnpm db:seed', { cwd: BACKEND, env, stdio: 'inherit' });

  console.log(`
${REHEARSAL_DATABASE} is ready. Start the backend on it, jobs paused and the limit raised:

  bash:        DATABASE_URL=${rehearsalUrl()} JOBS_ENABLED=false RATE_LIMIT_MAX=6000 pnpm dev:backend
  PowerShell:  $env:DATABASE_URL='${rehearsalUrl()}'; $env:JOBS_ENABLED='false'; $env:RATE_LIMIT_MAX='6000'; pnpm dev:backend

Then sign in as the first administrator (link in Mailpit, http://localhost:8026), create a
token in « Jetons d'API », and put it in reprises/.env with SITE_URL=http://localhost:4000.
Remove it all with: pnpm rehearsal drop`);
}

function drop(name: string): void {
  const sql = `DROP DATABASE IF EXISTS ${droppable(name)} WITH (FORCE)`;
  execFileSync('docker', [...COMPOSE, 'exec', '-T', 'db', 'psql', '-U', 'alpe', '-d', 'postgres', '-c', sql], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  console.log(`${name} dropped. Remove the journals of its runs from reprises/state/ too.`);
}

if (import.meta.main) {
  const [command, name = REHEARSAL_DATABASE] = process.argv.slice(2);
  try {
    if (command === 'create') create();
    else if (command === 'drop') drop(name);
    else throw new Error('usage: pnpm rehearsal create | drop');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'rehearsal failed');
    process.exitCode = 1;
  }
}
