import { defineMiddleware } from 'astro:middleware';

const HSTS_MAX_AGE_SECONDS = 63_072_000;

// Browser features the site never uses are switched off for the page and any embedded frame.
const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'camera=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'payment=()',
  'usb=()',
  'browsing-topics=()',
].join(', ');

const CSP_HEADER = 'Content-Security-Policy';
// Astro generates the policy (see security.csp in astro.config.mjs) but has no setting for this directive.
const CSP_FRAME_ANCESTORS = "frame-ancestors 'none'";

const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': PERMISSIONS_POLICY,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }
  // Extend the generated policy instead of replacing it: overwriting it would drop script-src and style-src.
  const generatedPolicy = response.headers.get(CSP_HEADER)?.replace(/[;\s]+$/, '');
  response.headers.set(
    CSP_HEADER,
    generatedPolicy ? `${generatedPolicy}; ${CSP_FRAME_ANCESTORS}` : CSP_FRAME_ANCESTORS,
  );
  if (import.meta.env.PROD) {
    response.headers.set(
      'Strict-Transport-Security',
      `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains; preload`,
    );
  }

  return response;
});
