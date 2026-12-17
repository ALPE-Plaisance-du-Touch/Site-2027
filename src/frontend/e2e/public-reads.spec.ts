import { randomInt } from 'node:crypto';
import { expect, test } from './support/test';

const API_URL = 'http://127.0.0.1:4100';

/** In the documentation range, each in a network of its own: the API counts an IPv6 network as one visitor. */
const visitorAddress = () => `2001:db8:${randomInt(0xffff).toString(16)}:${randomInt(0xffff).toString(16)}::1`;

test('counts public reads by visitor, and serves them all from one cache', async ({ request }) => {
  /** Reads the API has counted for an address before this one. */
  const countedFor = async (address: string) => {
    const response = await request.get(`${API_URL}/api/public/settings`, { headers: { 'x-forwarded-for': address } });
    expect(response.status()).toBe(200);
    const header = (name: string) => Number(response.headers()[name]);
    return header('x-ratelimit-limit') - header('x-ratelimit-remaining') - 1;
  };
  const first = visitorAddress();
  // A page of the list nobody has opened yet, the rest of the page being in the cache.
  const page = `/actualites?page=${randomInt(1_000, 100_000)}`;
  const open = async (address: string) => {
    const response = await request.get(page, { headers: { 'x-forwarded-for': address } });
    expect(response.status()).toBe(200);
  };

  await open(first);
  expect(await countedFor(first)).toBeGreaterThan(0);

  // Tests running beside this one refresh the cache with their writes: another visitor tries again.
  await expect(async () => {
    const other = visitorAddress();
    await open(other);
    expect(await countedFor(other)).toBe(0);
  }).toPass({ timeout: 20_000 });
});
