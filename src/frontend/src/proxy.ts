import { NextResponse, type NextRequest } from 'next/server';
import { buildContentSecurityPolicy } from '@/lib/csp';
import { redirectOf } from '@/lib/redirects';
import { BASE_URL } from '@/lib/site';

const CSP_HEADER = 'Content-Security-Policy';
const NONCE_HEADER = 'x-nonce';
/**
 * The pages every missing content and every visitor beyond the limit lead to: browsers and search
 * engines get their status, so that no content is dropped from an index for a busy minute.
 */
const STATUS_OF_PAGE = new Map([
  ['/introuvable', 404],
  ['/trop-de-demandes', 429],
]);

// Server Actions accept the media library's sendings (next.config.ts): every other form keeps
// Next.js's own limit, refused here before its body is read.
const UPLOAD_PATH = '/admin/mediatheque';
const UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
const FORM_MAX_BYTES = 1024 * 1024;

/** A sending the page cannot take: its size unsaid, or above the limit of its address. */
function refusedBody(request: NextRequest): NextResponse | null {
  if (request.method !== 'POST') return null;
  const length = Number(request.headers.get('content-length'));
  if (!request.headers.has('content-length') || !Number.isFinite(length)) return new NextResponse(null, { status: 411 });
  const limit = request.nextUrl.pathname === UPLOAD_PATH ? UPLOAD_MAX_BYTES : FORM_MAX_BYTES;
  return length > limit ? new NextResponse(null, { status: 413 }) : null;
}

/**
 * Answers a former address of the site with its redirect, before any rendering: a redirect wins
 * over a page of the same address. The query string is dropped. Then removes a final slash, and
 * otherwise sets a per-request
 * Content-Security-Policy.
 *
 * Next.js reads the nonce from the request header and stamps it on every script it emits,
 * so the policy needs no 'unsafe-inline' for scripts. The price: pages are rendered on each
 * request (see the root layout), a nonce cannot live in a cached page.
 */
export async function proxy(request: NextRequest) {
  const refused = refusedBody(request);
  if (refused) return refused;
  const redirect = await redirectOf(request.nextUrl.pathname);
  if (redirect) {
    return NextResponse.redirect(new URL(redirect.target, BASE_URL), redirect.permanent ? 301 : 302);
  }
  // What Next.js does by itself without skipTrailingSlashRedirect: one address per page.
  const { pathname, search } = request.nextUrl;
  if (pathname.length > 1 && pathname.endsWith('/')) {
    // Leading slashes folded too: `//other.site/` must never lead to another site.
    const path = `/${pathname.replace(/^\/+|\/+$/g, '')}`;
    return NextResponse.redirect(new URL(`${path}${search}`, BASE_URL), 308);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(CSP_HEADER, policy);

  const status = STATUS_OF_PAGE.get(request.nextUrl.pathname);
  const response =
    status !== undefined
      ? NextResponse.rewrite(request.nextUrl, { status, request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    // Pages only. Static assets carry no markup to protect, the API answers with the backend's
    // own, stricter policy, and /mesure/ is Umami's script and collection, relayed as they are.
    {
      source: '/((?!api/|_next/static|_next/image|favicon.png|robots.txt|\\.well-known/security.txt$|mesure/|healthz$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
