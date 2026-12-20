import { absolute } from '@/lib/seo';

// RFC 9116 asks for an expiry within a year: computed on each request, it never lapses.
const VALIDITY_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Where to report a security flaw (RFC 9116). The contact is the contact form, as everywhere on the
 * site: the public pages never show an address.
 */
export function GET() {
  const fields = [
    `Contact: ${absolute('/contact')}`,
    `Expires: ${new Date(Date.now() + VALIDITY_MS).toISOString()}`,
    'Preferred-Languages: fr, en',
    `Canonical: ${absolute('/.well-known/security.txt')}`,
    `Policy: ${absolute('/mentions-legales')}`,
  ];
  return new Response(`${fields.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
