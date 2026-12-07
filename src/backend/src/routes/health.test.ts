import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../testing/test-app.js';

// Nothing listens on port 1.
const UNREACHABLE_DATABASE_URL = 'postgresql://alpe:hunter2@127.0.0.1:1/alpe_test';

describe('probes', () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it('is ready when the database answers', async () => {
    app = await buildTestApp();
    const response = await app.inject({ method: 'GET', url: '/api/ready' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ready' });
  });

  it('is alive but not ready when the database is down', async () => {
    app = await buildTestApp({ DATABASE_URL: UNREACHABLE_DATABASE_URL });
    const ready = await app.inject({ method: 'GET', url: '/api/ready' });
    const health = await app.inject({ method: 'GET', url: '/api/health' });

    expect(ready.statusCode).toBe(503);
    expect(ready.json()).toEqual({
      error: 'unavailable',
      message: 'Service temporarily unavailable',
    });
    expect(health.statusCode).toBe(200);
  });
});
