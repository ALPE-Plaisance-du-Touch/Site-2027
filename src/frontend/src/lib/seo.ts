import type { Metadata } from 'next';
import type { PublicFile } from './public-types';
import { BASE_URL, SITE_DESCRIPTION, SITE_NAME } from './site';

/** What a share card shows best: a copy at least this wide, the full file otherwise. */
const SHARE_WIDTH = 1200;

/** The square logo, when a page has no image of its own. */
const DEFAULT_IMAGE = { url: '/partage.png', width: 512, height: 512, alt: 'Logo de l’ALPE' };

type ShareImage = { url: string; width?: number; height?: number; alt?: string };

/** An image of the library, at the copy a share card needs. Nothing for a document. */
export function shareImageOf(file: PublicFile | null | undefined): ShareImage | undefined {
  if (!file || file.kind !== 'IMAGE') return undefined;
  const key = encodeURIComponent(file.id);
  const copy = file.versions.find(({ width }) => width >= SHARE_WIDTH);
  const size = copy ?? { width: file.width ?? undefined, height: file.height ?? undefined };
  return {
    url: copy ? `/api/media/${key}/${copy.width}` : `/api/media/${key}/file`,
    width: size.width,
    height: size.height,
    alt: file.altText ?? undefined,
  };
}

interface PageDescription {
  title: string;
  description?: string | null;
  /** The canonical address, from the root. */
  path: string;
  image?: ShareImage | undefined;
  /** An article tells when it was published. */
  article?: { publishedTime: string };
  /** The home page: its title without the site's name after it. */
  isHome?: boolean;
}

/**
 * Title, description, canonical address and share card of a public page. Every page passes its
 * own: Next.js replaces the share card of the root layout as a whole.
 */
export function publicMetadata({ title, description, path, image, article, isHome = false }: PageDescription): Metadata {
  const text = description ?? SITE_DESCRIPTION;
  return {
    title: isHome ? { absolute: title } : title,
    description: text,
    alternates: { canonical: path },
    openGraph: {
      ...(article ? { type: 'article', publishedTime: article.publishedTime } : { type: 'website' }),
      title,
      description: text,
      url: path,
      siteName: SITE_NAME,
      locale: 'fr_FR',
      images: [image ?? DEFAULT_IMAGE],
    },
    twitter: { card: image ? 'summary_large_image' : 'summary' },
  };
}

/** An address of the site as search engines read it, from the root. */
export const absolute = (path: string) => `${BASE_URL}${path}`;
