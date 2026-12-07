import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Scope } from '../auth/scopes.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';
import { MemoryMailer, buildTestApp } from '../testing/test-app.js';

const PING = { jsonrpc: '2.0', id: 1, method: 'ping' };

describe('MCP server', () => {
  let context: TestContext;
  let admin: string;
  let endpoint: URL;
  const clients: Client[] = [];

  beforeAll(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
    endpoint = new URL('/api/mcp', await context.app.listen({ port: 0, host: '127.0.0.1' }));
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => client.close()));
    await context.app.close();
  });

  /** A standard client, over a real connection. */
  async function connect(token: string, mode: 'legacy' | 'auto' = 'auto') {
    const client = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode } });
    await client.connect(
      new StreamableHTTPClientTransport(endpoint, {
        authProvider: { token: async () => token },
      }),
    );
    clients.push(client);

    const use = async (name: string, input: Record<string, unknown> = {}) => {
      const { content, isError } = await client.callTool({ name, arguments: input });
      const [first] = content;
      const text = first?.type === 'text' ? first.text : '';
      return { text, isError };
    };
    return {
      client,
      use,
      listRoutes: async () =>
        JSON.parse((await use('list_routes')).text) as {
          method: string;
          path: string;
          querystring?: object;
        }[],
      callRoute: async (method: string, path: string, rest: object = {}) =>
        JSON.parse((await use('call_route', { method, path, ...rest })).text),
    };
  }

  const tokenFor = async (...scopes: Scope[]) =>
    (await createToken(context, admin, scopes)).token;

  it.each(['legacy', 'auto'] as const)('serves a standard client (%s protocol)', async (mode) => {
    const agent = await connect(await tokenFor('audit:read'), mode);

    const { tools } = await agent.client.listTools();
    expect(tools.map(({ name }) => name)).toEqual(['list_routes', 'call_route']);
    const routes = await agent.listRoutes();
    expect(routes).toMatchObject([
      { method: 'GET', path: '/api/audit-log', querystring: { type: 'object' } },
    ]);
    const answer = await agent.callRoute('GET', '/api/audit-log', { query: { pageSize: 1 } });
    expect(answer).toMatchObject({ status: 200, body: { pageSize: 1 } });
    expect(answer.body.items).toHaveLength(1);
  });

  it('answers what the API answers, refusals included', async () => {
    const token = await tokenFor('audit:read');
    const agent = await connect(token);

    for (const url of [
      '/api/audit-log?pageSize=1000',
      '/api/accounts',
      '/api/accounts/admin',
      '/api/session',
      '/api/api-tokens',
    ]) {
      const direct = await callWithToken(context, token, { url });
      expect(direct.statusCode).toBeGreaterThanOrEqual(400);
      expect(await agent.callRoute('GET', url)).toEqual({
        status: direct.statusCode,
        body: direct.json(),
      });
    }
    const refused = await agent.use('call_route', { method: 'GET', path: '/api/accounts' });
    expect(refused.isError).toBe(true);
  });

  it('fills path parameters', async () => {
    const agent = await connect(await tokenFor('accounts:read'));

    expect(await agent.callRoute('GET', '/api/accounts/admin')).toMatchObject({
      status: 200,
      body: { id: 'admin' },
    });
    expect(await agent.callRoute('GET', '/api/accounts/a%2Fb')).toMatchObject({ status: 404 });
  });

  it.each([
    ['GET', '/api/health'],
    ['GET', '/api/%68ealth'],
    ['GET', '/api/accounts/../openapi.json'],
    ['GET', '/api/accounts/%2e%2e/openapi.json'],
    ['GET', '/api/accounts/admin/%65xport'],
    ['GET', '/api/accounts/%E0%A4%A'],
    ['GET', '/api//accounts'],
    ['POST', '/api/mcp'],
    ['POST', '/api/api-tokens'],
    ['POST', '/api/%61ccounts'],
    ['POST', '/api/auth/sign-out'],
    ['DELETE', '/api/accounts/admin'],
  ])('refuses %s %s, which has no scope', async (method, path) => {
    const agent = await connect(await tokenFor('accounts:read', 'audit:read'));

    expect(await agent.callRoute(method, path)).toMatchObject({
      status: 403,
      body: { error: 'insufficient_scope' },
    });
  });

  it('cuts an answer too long to be read', async () => {
    await context.app.db.auditLog.createMany({
      data: Array.from({ length: 100 }, () => ({
        authorType: 'SYSTEM' as const,
        action: 'UPDATE',
        objectType: 'ACCOUNT',
        objectId: 'x',
        summary: 'x'.repeat(2000),
      })),
    });
    const agent = await connect(await tokenFor('audit:read'));
    const { text } = await agent.use('call_route', {
      method: 'GET',
      path: '/api/audit-log',
      query: { pageSize: 100 },
    });

    expect(text.length).toBeLessThan(100_200);
    expect(text).toContain('[Truncated');
  });

  it('follows its owner at once', async () => {
    await insertAccount(context, 'sacha', 'ADMIN');
    const cookie = await signIn(context, 'sacha@example.org');
    const agent = await connect((await createToken(context, cookie, ['audit:read'])).token);
    expect(await agent.listRoutes()).toHaveLength(1);

    await call(context, admin, {
      method: 'PATCH',
      url: '/api/accounts/sacha',
      payload: { role: 'EDITOR' },
    });
    expect(await agent.listRoutes()).toEqual([]);
    expect(await agent.callRoute('GET', '/api/audit-log')).toMatchObject({ status: 403 });

    await call(context, admin, { method: 'POST', url: '/api/accounts/sacha/disable' });
    await expect(agent.listRoutes()).rejects.toThrowError();
  });

  it('counts the calls of an agent in its own rate limit', async () => {
    const mailer = new MemoryMailer();
    const app = await buildTestApp({ RATE_LIMIT_MAX: '9' }, { mailer });
    const token = await tokenFor('audit:read');
    try {
      const post = () =>
        callWithToken({ app, mailer }, token, {
          method: 'POST',
          url: '/api/mcp',
          remoteAddress: '203.0.113.7',
          headers: { accept: 'application/json, text/event-stream' },
          payload: {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'call_route', arguments: { method: 'GET', path: '/api/audit-log' } },
          },
        });
      // Each message counts twice: itself, then the route it calls.
      const statuses = [];
      for (let index = 0; index < 5; index += 1) {
        // The status the tool reports, in JSON inside JSON.
        statuses.push(/\{\\"status\\":(\d+)/.exec((await post()).body)?.[1]);
      }
      expect(statuses).toEqual(['200', '200', '200', '200', '429']);
    } finally {
      await app.close();
    }
  });

  it('wants a token, one message at a time, by POST', async () => {
    const token = await tokenFor('audit:read');
    const post = { method: 'POST', url: '/api/mcp', payload: PING } as const;

    expect((await context.app.inject(post)).statusCode).toBe(401);
    expect((await call(context, admin, post)).statusCode).toBe(401);
    expect((await callWithToken(context, 'alpe_wrong', post)).statusCode).toBe(401);

    const batch = await callWithToken(context, token, { ...post, payload: [PING, PING] });
    expect(batch.statusCode).toBe(400);
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE'] as const) {
      const response = await callWithToken(context, token, { method, url: '/api/mcp' });
      expect(response.statusCode).toBe(405);
      expect(response.headers.allow).toBe('POST');
    }
  });

  it('keeps the security headers of the API', async () => {
    const response = await callWithToken(context, await tokenFor('audit:read'), {
      method: 'POST',
      url: '/api/mcp',
      headers: { accept: 'application/json, text/event-stream' },
      payload: PING,
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});
