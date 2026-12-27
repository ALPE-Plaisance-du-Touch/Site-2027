import Link from 'next/link';
import { formatIcon, formatName } from '@/components/content/file-formats';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import type { Media } from '@/lib/api-types';
import { formatSize } from './limits';
import { PATH, imageSources, lacksAltText, lacksTranscript } from './read';

interface MediaCardProps {
  media: Media;
  /** The list with this file open beside it. */
  selectHref: string;
  isSelected: boolean;
}

// Two to six columns: see the page.
const SIZES = '(min-width: 64rem) 190px, (min-width: 40rem) 25vw, 50vw';

/** One file of the grid. Its name opens it: beside the list on a wide screen, alone on a phone. */
export function MediaCard({ media, selectHref, isSelected }: MediaCardProps) {
  const { id, kind, fileName, contentType, size, width, height } = media;
  const isImage = kind === 'IMAGE';
  // Two lines at most: the file once open gives its whole name.
  const linkClass = 'text-sm font-bold wrap-anywhere';
  const name = <span className="line-clamp-2">{fileName}</span>;
  return (
    <li
      className={`flex flex-col overflow-hidden rounded-lg border bg-card shadow-sm ${isSelected ? 'border-primary' : 'border-line-subtle'}`}
    >
      <div className="relative flex aspect-4/3 items-center justify-center bg-page-muted">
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
            // Out of the flow: a portrait would stretch the frame.
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <Icon icon={formatIcon(contentType)} className="h-8 text-muted" />
        )}
      </div>
      <div className="flex flex-col items-start gap-2 p-3">
        <Link
          href={selectHref}
          aria-current={isSelected ? 'true' : undefined}
          title={fileName}
          className={`hidden lg:block ${linkClass}`}
        >
          {name}
        </Link>
        <Link href={`${PATH}/${encodeURIComponent(id)}`} title={fileName} className={`lg:hidden ${linkClass}`}>
          {name}
        </Link>
        <p className="m-0 text-xs text-muted">
          <span className="inline-block first-letter:uppercase">{isImage ? 'Image' : formatName(contentType)}</span> · <span className="whitespace-nowrap">{formatSize(size)}</span>
        </p>
        {lacksAltText(media) ? (
          <Badge tone="warning">
            À décrire<span className="sr-only">&nbsp;: texte alternatif manquant</span>
          </Badge>
        ) : null}
        {lacksTranscript(media) ? (
          <Badge tone="warning">
            À transcrire<span className="sr-only">&nbsp;: transcription manquante</span>
          </Badge>
        ) : null}
      </div>
    </li>
  );
}
