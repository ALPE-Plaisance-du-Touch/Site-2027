import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const backendUrl = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
// Umami, the audience measurement: absent locally and in the tests, which then measure nothing.
const umamiUrl = process.env.UMAMI_URL;

const HSTS_MAX_AGE_SECONDS = 63_072_000;

// Files sent to the media library go through a Server Action: several of 10 MB at most each, as
// the API accepts them, and the boundaries of the form. Kept in step with mediatheque/limits.ts.
// src/proxy.ts holds every other address to 1 MB.
const UPLOAD_BODY_LIMIT = '50mb';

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
].join(', ');

const nextConfig: NextConfig = {
  // Set by the Dockerfile only: this output replaces `next start` and needs symbolic links, which
  // Windows refuses.
  output: process.env.BUILD_STANDALONE === 'true' ? 'standalone' : undefined,
  // No `X-Powered-By: Next.js`: it names the stack to whoever probes it.
  poweredByHeader: false,
  // The instructions for AI agents are in CLAUDE.md, at the root: no generated AGENTS.md.
  agentRules: false,
  reactStrictMode: true,
  // A former address keeps its final slash until src/proxy.ts has looked it up, so that it gets one
  // 301 to its page rather than a 308 first. The proxy removes the slash of the other pages itself.
  skipTrailingSlashRedirect: true,
  experimental: {
    serverActions: { bodySizeLimit: UPLOAD_BODY_LIMIT },
    // src/proxy.ts runs before each action, and would cut a larger body short.
    proxyClientMaxBodySize: UPLOAD_BODY_LIMIT,
  },
  images: { formats: ['image/avif', 'image/webp'] },
  async rewrites() {
    return {
      // Before the pages: the catch-all page of the site would answer these addresses otherwise.
      // Only the script and the collection of Umami are relayed, never its dashboard.
      beforeFiles: umamiUrl
        ? [
            { source: '/mesure/script.js', destination: `${umamiUrl}/mesure.js` },
            { source: '/mesure/envoi', destination: `${umamiUrl}/envoi` },
          ]
        : [],
      // The browser only ever talks to this origin; the API is relayed to the backend.
      afterFiles: [{ source: '/api/:path*', destination: `${backendUrl}/api/:path*` }],
      fallback: [],
    };
  },
  async headers() {
    // The Content-Security-Policy is set per request, with a nonce, by src/proxy.ts.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          ...(isDev
            ? []
            : [
                {
                  key: 'Strict-Transport-Security',
                  value: `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains; preload`,
                },
              ]),
        ],
      },
    ];
  },
};

export default nextConfig;
