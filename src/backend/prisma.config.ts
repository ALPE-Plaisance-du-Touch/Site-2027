import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Read by the Prisma CLI only. The application gets its configuration from src/config.ts.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` never connects, so it must work without a database URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
