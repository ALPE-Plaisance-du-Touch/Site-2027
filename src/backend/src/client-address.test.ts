import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { trustProxyHops } from './client-address.js';

const PROXY = '172.18.0.5';
const VISITOR = '203.0.113.7';

async function clientAddress(hops: number, peer: string, forwardedFor: string): Promise<string> {
  const app = Fastify({ trustProxy: trustProxyHops(hops) });
  app.get('/', (request) => request.ip);
  const response = await app.inject({
    url: '/',
    remoteAddress: peer,
    headers: { 'x-forwarded-for': forwardedFor },
  });
  await app.close();
  return response.body;
}

describe('client address', () => {
  it('ignores the header when no proxy is declared', async () => {
    expect(await clientAddress(0, PROXY, VISITOR)).toBe(PROXY);
  });

  it('reads the visitor behind one proxy', async () => {
    expect(await clientAddress(1, PROXY, VISITOR)).toBe(VISITOR);
    expect(await clientAddress(1, `::ffff:${PROXY}`, VISITOR)).toBe(VISITOR);
  });

  it('ignores what the visitor added to the header', async () => {
    expect(await clientAddress(1, PROXY, `198.51.100.1, ${VISITOR}`)).toBe(VISITOR);
  });

  it('never trusts a public peer', async () => {
    expect(await clientAddress(1, VISITOR, '198.51.100.1')).toBe(VISITOR);
  });
});
