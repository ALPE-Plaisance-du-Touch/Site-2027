import type { PublicFile } from '@/lib/public-types';
import { mediaSources } from '../media-sources';

interface FigureProps {
  media: PublicFile;
  caption: string | null;
  /** Shown for its look only: an empty alternative, whatever the library says. */
  decorative: boolean;
  /** The first image of a page, often its largest element: loaded first rather than late. */
  priority?: boolean;
}

/** An image of the library, at the width the browser needs, with its caption and credit. */
export function Figure({ media, caption, decorative, priority = false }: FigureProps) {
  const credit = media.credit;
  return (
    <figure className="m-0 my-6 flex flex-col gap-2">
      {/* The API already stores the copies that next/image would make again. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...mediaSources(media)}
        sizes="(min-width: 48rem) 760px, 100vw"
        width={media.width ?? undefined}
        height={media.height ?? undefined}
        alt={decorative ? '' : (media.altText ?? '')}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        className="h-auto w-full rounded-md"
      />
      {caption || credit ? (
        <figcaption className="text-sm text-muted">
          {caption}
          {caption && credit ? ' ' : null}
          {credit ? <span>({credit})</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
