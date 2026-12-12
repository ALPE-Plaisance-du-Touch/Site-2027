import { headers } from 'next/headers';

/**
 * Structured data for search engines (schema.org). The script carries the request's nonce, or
 * the security policy would refuse it; `<` is escaped so that no text can close it.
 */
export async function JsonLd({ data }: { data: Record<string, unknown> }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}
