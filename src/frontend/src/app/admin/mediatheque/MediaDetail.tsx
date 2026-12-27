import Link from 'next/link';
import { formatIcon, formatName } from '@/components/content/file-formats';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { MediaDetail as Detail } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { CONTENT_KINDS, labelOf } from '@/lib/labels';
import { TextsForm } from './TextsForm';
import { updateTexts } from './actions';
import { formatSize } from './limits';
import { PATH, fileUrl, imageSources, lacksAltText, lacksTranscript } from './read';

/** Where the record of each kind of content is, once it has a screen. */
const RECORDS = new Map([
  ['PAGE', '/admin/pages'],
  ['ACTION', '/admin/actions'],
  ['NEWS', '/admin/actualites'],
  ['EVENT', '/admin/agenda'],
  ['SCHOOL', '/admin/etablissements'],
  ['MANDATE', '/admin/mandats'],
]);

interface MediaDetailProps {
  media: Detail;
  /** The filters of the list it was opened from; null on a page of its own. */
  list: string | null;
  /** h2 beside the list, h1 on a page of its own. */
  headingLevel: 1 | 2;
}

/** One file: its preview, its texts, where it is used, and its deletion. */
export function MediaDetail({ media, list, headingLevel }: MediaDetailProps) {
  const { id, kind, fileName, contentType, size, width, height, uses } = media;
  const isImage = kind === 'IMAGE';
  const isAudio = kind === 'AUDIO';
  const nature = isAudio ? 'Enregistrement sonore' : 'Document';
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const Subheading = headingLevel === 1 ? 'h2' : 'h3';
  const key = encodeURIComponent(id);

  return (
    <section
      aria-labelledby="media-detail-title"
      className="@container min-w-0 rounded-lg border border-line-subtle bg-card p-5 shadow-sm"
    >
      {/* Beside the list there is room for one column only. */}
      <div className="grid items-start gap-5 @panels:grid-cols-2 @panels:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex aspect-16/10 items-center justify-center overflow-hidden rounded-md bg-page-muted">
            {isImage ? (
              // The API already stores the copies that next/image would make again.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...imageSources(media)}
                sizes="(min-width: 64rem) 460px, 100vw"
                width={width ?? undefined}
                height={height ?? undefined}
                alt={media.altText ?? ''}
                className="h-full w-full object-contain"
              />
            ) : (
              <Icon icon={formatIcon(contentType)} className="h-16 text-muted" />
            )}
          </div>
          {isAudio ? (
            <audio controls preload="none" src={fileUrl(id)} aria-label={`Écouter ${fileName}`} className="w-full" />
          ) : null}

          <div className="flex flex-col gap-1">
            <Heading id="media-detail-title" className="m-0 font-heading text-xl wrap-anywhere">
              {fileName}
            </Heading>
            <p className="m-0 text-sm text-muted">
              {isImage ? `Image ${width} × ${height} px` : `${nature}, ${formatName(contentType)}`} · {formatSize(size)} · ajouté
              le {formatDay(media.createdAt)}
              {media.uploadedBy ? ` par ${media.uploadedBy.name}` : ''}
            </p>
            {lacksAltText(media) ? (
              <p className="m-0">
                <Badge tone="warning">Texte alternatif manquant</Badge>
              </p>
            ) : null}
            {lacksTranscript(media) ? (
              <p className="m-0">
                <Badge tone="warning">Transcription manquante</Badge>
              </p>
            ) : null}
            <a href={fileUrl(id)} download={isAudio ? fileName : undefined} className="self-start py-1 text-sm font-bold">
              {isImage ? 'Ouvrir l’image en taille réelle' : `Télécharger ${fileName}`}
            </a>
          </div>

          {isImage ? null : (
            <p className="m-0 text-sm">
              {isAudio ? 'Un enregistrement' : 'Un document'} est gardé tel quel&nbsp;: ses propriétés, comme son
              auteur, {isAudio ? 'son titre' : 'ses commentaires'} ou le logiciel qui l’a fait, restent lisibles
              par qui le télécharge.
            </p>
          )}

        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <TextsForm
            // A new form after each save, so that it starts from what is stored.
            key={`${media.updatedAt}`}
            action={updateTexts.bind(null, id, kind, list)}
            kind={kind}
            initial={{
              altText: media.altText ?? '',
              transcript: media.transcript ?? '',
              caption: media.caption ?? '',
              credit: media.credit ?? '',
              peopleConsent: media.peopleConsent,
            }}
          />

          <div className="flex flex-col gap-2">
            <Subheading className="m-0 text-md">Utilisé dans</Subheading>
            {uses.length === 0 ? (
              <p className="m-0 text-sm">Aucun contenu.</p>
            ) : (
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
                {uses.map((use) => {
                  const record = RECORDS.get(use.kind);
                  const title = use.title ?? 'contenu supprimé';
                  return (
                    <li key={`${use.kind}:${use.id}`}>
                      {labelOf(CONTENT_KINDS, use.kind)}&nbsp;:{' '}
                      {record && use.title ? (
                        <Link href={`${record}/${encodeURIComponent(use.id)}`}>{title}</Link>
                      ) : (
                        title
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {uses.length === 0 ? (
            <Link
              href={`${PATH}/${key}/supprimer`}
              className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}
            >
              Supprimer le fichier
            </Link>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                disabled
                aria-describedby="media-in-use"
                className={buttonClasses({ variant: 'outline', size: 'lg' })}
              >
                Supprimer le fichier
              </button>
              <p id="media-in-use" className="m-0 text-sm text-muted">
                Un fichier utilisé dans un contenu ne peut pas être supprimé&nbsp;: retirez-le d’abord de ce
                contenu.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
