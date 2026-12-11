import { faFilePdf } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import type { Media } from '@/lib/api-types';
import { formatSize } from './limits';
import { PATH, imageSources, lacksAltText } from './read';

interface MediaCardProps {
  media: Media;
  /** The list with this file open beside it. */
  selectHref: string;
  isSelected: boolean;
}

// Its column is about 260 px wide, twice on a dense screen.
const SIZES = '(min-width: 64rem) 260px, (min-width: 40rem) 50vw, 100vw';

/** One file of the grid. Its name opens it: beside the list on a wide screen, alone on a phone. */
export function MediaCard({ media, selectHref, isSelected }: MediaCardProps) {
  const { id, kind, fileName, size, width, height } = media;
  const isImage = kind === 'IMAGE';
  const linkClass = 'font-bold wrap-anywhere';
  return (
    <li
      className={`flex flex-col overflow-hidden rounded-lg border bg-card shadow-sm ${isSelected ? 'border-primary' : 'border-line-subtle'}`}
    >
      <div className="flex aspect-4/3 items-center justify-center bg-page-muted">
        {isImage ? (
          // The alt text is the file name beside: the image itself adds nothing to read.
          // The API already stores the copies that next/image would make again.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...imageSources(media)}
            sizes={SIZES}
            width={width ?? undefined}
            height={height ?? undefined}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <Icon icon={faFilePdf} className="h-12 text-muted" />
        )}
      </div>
      <div className="flex flex-col items-start gap-2 p-4">
        <Link
          href={selectHref}
          aria-current={isSelected ? 'true' : undefined}
          className={`hidden lg:inline ${linkClass}`}
        >
          {fileName}
        </Link>
        <Link href={`${PATH}/${encodeURIComponent(id)}`} className={`lg:hidden ${linkClass}`}>
          {fileName}
        </Link>
        <p className="m-0 text-sm text-muted">
          {isImage ? 'Image' : 'Document PDF'} · {formatSize(size)}
        </p>
        {lacksAltText(media) ? <Badge tone="warning">Texte alternatif manquant</Badge> : null}
      </div>
    </li>
  );
}
