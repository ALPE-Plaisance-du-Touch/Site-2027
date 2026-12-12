import { mediaSources } from '@/components/content/media-sources';
import type { PublicFile } from '@/lib/public-types';

interface LibraryImageProps {
  file: PublicFile;
  /** What the browser picks the copy from, as for `sizes`. */
  sizes: string;
  /** Beside a title that says the same: no alternative. */
  decorative?: boolean;
  /** The main image of the page, loaded first. */
  priority?: boolean;
  className?: string;
}

/** An image of the library, at the width the browser needs. */
export function LibraryImage({ file, sizes, decorative = false, priority = false, className = '' }: LibraryImageProps) {
  return (
    // The API already stores the copies that next/image would make again.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...mediaSources(file)}
      sizes={sizes}
      width={file.width ?? undefined}
      height={file.height ?? undefined}
      alt={decorative ? '' : (file.altText ?? '')}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      className={`h-auto w-full ${className}`}
    />
  );
}
