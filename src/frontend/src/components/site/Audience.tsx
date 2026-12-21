import { headers } from 'next/headers';
import { BASE_URL } from '@/lib/site';

/**
 * Umami, the audience measurement of the public pages: no cookie, its script and collection served
 * from this origin (next.config.ts relays /mesure/ to it). Nothing at all without a website
 * identifier, as locally and in the tests. A browser asking not to be tracked is not counted.
 */
export async function Audience() {
  const websiteId = process.env.UMAMI_WEBSITE_ID;
  if (!websiteId) return null;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <script
      defer
      src="/mesure/script.js"
      nonce={nonce}
      data-website-id={websiteId}
      data-host-url={`${BASE_URL}/mesure`}
      data-do-not-track="true"
    />
  );
}
