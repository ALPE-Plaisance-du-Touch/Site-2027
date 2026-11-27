import { defineConfig, fontProviders } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';

// Brand typefaces are self-hosted at build time (no request to Google from visitors' browsers).
const brandFont = (name, cssVariable, weights) => ({
  provider: fontProviders.google(),
  name,
  cssVariable,
  weights,
  styles: ['normal'],
  subsets: ['latin', 'latin-ext'],
  fallbacks: ['system-ui', 'sans-serif'],
});

export default defineConfig({
  site: 'https://alpe-plaisance.org',
  trailingSlash: 'always',
  // Every page goes through the server so that the middleware can set security headers
  // and content can come from the API without a rebuild.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  security: {
    checkOrigin: true,
    // Astro adds the hashes of its own scripts and styles to script-src and style-src.
    // Directives that a <meta> policy cannot carry (frame-ancestors) are sent by src/middleware.ts.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
    },
  },
  fonts: [
    brandFont('Baloo 2', '--font-baloo', ['400 800']),
    brandFont('Quicksand', '--font-quicksand', ['400 700']),
    brandFont('Nunito', '--font-nunito', ['300 900']),
  ],
});
