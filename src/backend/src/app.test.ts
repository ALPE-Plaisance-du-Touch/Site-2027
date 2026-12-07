import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { API_VERSION } from './version.js';

const RATE_LIMIT_MAX = 1000;

describe('API foundations', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(loadConfig({ NODE_ENV: 'test', RATE_LIMIT_MAX: String(RATE_LIMIT_MAX) }));
    app.get('/api/boom', () => {
      throw new Error('database password is hunter2');
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers the liveness probe', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.statusCode).toBe(418);
    expect(response.json()).toEqual({ status: 'ok', version: API_VERSION });
  });

  it('sends hardened security headers', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a JSON body for unknown routes', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/does-not-exist' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'not_found', message: 'Resource not found' });
  });

  it('never leaks internal error details', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/boom' });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('hunter2');
    expect(response.json()).toEqual({ error: 'internal_error', message: 'Internal server error' });
  });

  it('documents routes in the OpenAPI description', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/openapi.json' });
    const document = response.json<{ openapi: string; paths: Record<string, unknown> }>();

    expect(document.openapi).toBe('3.1.0');
    expect(document.paths).toHaveProperty('/api/health');
    expect(document.paths).not.toHaveProperty('/api/openapi.json');
  });

  it('rate limits a client that exceeds its budget', async () => {
    const limited = await buildApp(loadConfig({ NODE_ENV: 'test', RATE_LIMIT_MAX: '2' }));
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await limited.inject({ method: 'GET', url: '/api/health' });
      statuses.push(response.statusCode);
    }
    await limited.close();

    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe('configuration', () => {
  it('rejects an invalid environment without echoing its values', () => {
    expect(() => loadConfig({ PORT: 'secret-not-a-port' })).toThrowError(
      'Invalid environment configuration: PORT',
    );
  });
});
