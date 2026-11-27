/**
 * Content-Security-Policy of every page. Everything is served from our own origin:
 * no font, script, style or image CDN.
 *
 * - Scripts run only with the request nonce; 'strict-dynamic' lets those scripts load their chunks.
 * - Style sheets come from our origin or carry the nonce. Inline `style` attributes stay allowed
 *   (style-src-attr): React's `style` prop and next/image rely on them, and they cannot carry a nonce.
 * - Development needs 'unsafe-eval' (React rebuilds stack traces with it) and inline styles (hot reload).
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!isDev) {
    directives.push('upgrade-insecure-requests');
  }
  return directives.join('; ');
}
