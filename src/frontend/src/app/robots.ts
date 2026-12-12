import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/seo';
import { ALLOW_INDEXING } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  if (!ALLOW_INDEXING) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    // The images of the library stay open: the share cards of the pages show them.
    rules: { userAgent: '*', allow: ['/', '/api/media/'], disallow: ['/admin', '/api/'] },
    sitemap: absolute('/sitemap.xml'),
  };
}
