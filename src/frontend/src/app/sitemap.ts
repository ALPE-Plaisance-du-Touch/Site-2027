import type { MetadataRoute } from 'next';
import { readPublic } from '@/lib/public-api';
import { absolute } from '@/lib/seo';

// Read from the API at each request, through its cache: the build has no API to read from.
export const dynamic = 'force-dynamic';

/** The lists, whose content changes with what they list. */
const LISTS = ['/', '/actions', '/etablissements', '/actualites', '/agenda', '/association/equipe', '/adhesion', '/contact', '/mesure-d-audience', '/plan-du-site'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { entries } = await readPublic<{ entries: { path: string; updatedAt: string }[] }>('/api/public/sitemap');
  return [
    ...LISTS.map((path) => ({ url: absolute(path) })),
    ...entries.map(({ path, updatedAt }) => ({ url: absolute(path), lastModified: updatedAt })),
  ];
}
