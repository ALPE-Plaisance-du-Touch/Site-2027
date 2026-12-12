import { NextResponse, type NextRequest } from 'next/server';
import { buildContentSecurityPolicy } from '@/lib/csp';

const CSP_HEADER = 'Content-Security-Policy';
const NONCE_HEADER = 'x-nonce';
const MISSING_PATH = '/introuvable';

/**
 * Sets a per-request Content-Security-Policy.
 *
 * Next.js reads the nonce from the request header and stamps it on every script it emits,
 * so the policy needs no 'unsafe-inline' for scripts. The price: pages are rendered on each
 * request (see the root layout), a nonce cannot live in a cached page.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(CSP_HEADER, policy);

  // The page every missing content leads to: a 404 for browsers and search engines alike.
  const response =
    request.nextUrl.pathname === MISSING_PATH
      ? NextResponse.rewrite(request.nextUrl, { status: 404, request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    // Pages only. Static assets carry no markup to protect, and the API answers with the
    // backend's own, stricter policy.
    {
      source: '/((?!api/|_next/static|_next/image|favicon.png|robots.txt|healthz$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
