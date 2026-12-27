import { faFileArrowDown } from '@fortawesome/free-solid-svg-icons';
import { Icon } from '@/components/ui/Icon';
import type { PublicFile } from '@/lib/public-types';
import { formatName } from '../file-formats';
import { fileUrl, formatSize } from '../media-sources';

interface RecordingProps {
  media: PublicFile;
  title: string | null;
}

/** A recording of the library: the player of the browser, the file to keep, and what it says. */
export function Recording({ media, title }: RecordingProps) {
  const name = title ?? media.fileName ?? 'Enregistrement sonore';
  // Blank lines separate the paragraphs of a transcript.
  const paragraphs = (media.transcript ?? '').split(/\n\s*\n/).filter((each) => each.trim());
  return (
    <figure className="m-0 my-6 flex flex-col gap-3 rounded-md bg-card-muted p-4">
      <figcaption className="font-bold text-strong">
        {name}
        {media.credit ? <span className="font-regular text-sm text-muted"> ({media.credit})</span> : null}
      </figcaption>
      {/* Nothing is fetched before someone plays it. Its text alternative is the transcript below. */}
      <audio controls preload="none" src={fileUrl(media.id)} aria-label={name} className="w-full" />
      <a
        href={fileUrl(media.id)}
        download={media.fileName ?? true}
        className="inline-flex items-center gap-2 self-start py-1 text-sm font-bold"
      >
        <Icon icon={faFileArrowDown} />
        <span>
          Télécharger<span className="sr-only"> {name}</span>{' '}
          <span className="font-regular text-muted">
            ({formatName(media.contentType)}, {formatSize(media.size)})
          </span>
        </span>
      </a>
      {paragraphs.length > 0 ? (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-bold text-link">
            Transcription<span className="sr-only"> de {name}</span>
          </summary>
          <div className="mt-2 text-base">
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        </details>
      ) : null}
    </figure>
  );
}
