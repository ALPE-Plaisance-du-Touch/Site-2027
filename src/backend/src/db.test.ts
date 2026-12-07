import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, resetDatabase } from './testing/test-app.js';

describe('database schema', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app.db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('gives a new account the weakest role', async () => {
    await app.db.$executeRaw`
      INSERT INTO "user" (id, name, email, origin, "updatedAt")
      VALUES ('u1', 'Camille', 'camille@example.org', 'ADMINISTRATOR', now())`;

    const account = await app.db.user.findUniqueOrThrow({ where: { id: 'u1' } });

    expect(account.role).toBe('READER');
    expect(account.disabledAt).toBeNull();
  });
});
