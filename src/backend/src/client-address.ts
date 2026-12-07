import { BlockList, isIP } from 'node:net';

// Where our own reverse proxies can be: the loopback and private networks.
const PROXY_NETWORKS = new BlockList();
for (const [network, prefix] of [
  ['10.0.0.0', 8],
  ['127.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
] as const) {
  PROXY_NETWORKS.addSubnet(network, prefix, 'ipv4');
}
PROXY_NETWORKS.addSubnet('fc00::', 7, 'ipv6');
PROXY_NETWORKS.addAddress('::1', 'ipv6');

const IPV4_MAPPED_PREFIX = '::ffff:';

function isProxyAddress(address: string): boolean {
  // A dual-stack socket reports an IPv4 peer as ::ffff:172.18.0.5.
  const plain = address.startsWith(IPV4_MAPPED_PREFIX)
    ? address.slice(IPV4_MAPPED_PREFIX.length)
    : address;
  const family = isIP(plain);
  return family !== 0 && PROXY_NETWORKS.check(plain, family === 4 ? 'ipv4' : 'ipv6');
}

/**
 * Value of Fastify's `trustProxy` for a number of reverse proxies.
 *
 * Fastify ignores a plain number, hence the function. Addresses are counted back from the
 * socket, so whatever a visitor writes in X-Forwarded-For never counts, and a public peer is
 * always the client itself.
 */
export function trustProxyHops(hops: number): false | ((address: string, hop: number) => boolean) {
  if (hops === 0) return false;
  return (address, hop) => hop < hops && isProxyAddress(address);
}
