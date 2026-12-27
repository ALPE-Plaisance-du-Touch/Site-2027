import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import type { PublicationStatus } from '@/lib/api-types';
import { formatMoment, parisLocal } from '@/lib/dates';

interface PublicationPanelProps {
  status: PublicationStatus;
  publishedAt: string | null;
  /** Takes the form, with an optional `publishedAt` typed in Paris. */
  publish: (form: FormData) => Promise<void>;
  unpublish: () => Promise<void>;
  previewHref: string;
  /** Images that kept the last publication from going through, from the address. */
  missingAltText: string[];
  /** Recordings that did, likewise. */
  missingTranscript: string[];
}

export function PublicationBadge({ status }: { status: PublicationStatus }) {
  if (status === 'PUBLISHED') return <Badge tone="success">Publié</Badge>;
  if (status === 'SCHEDULED') return <Badge tone="info">Programmé</Badge>;
  return <Badge>Brouillon</Badge>;
}

function FileLinks({ ids }: { ids: string[] }) {
  return (
    <ul className="m-0 mt-2 list-disc pl-5">
      {ids.map((id) => (
        <li key={id}>
          <Link href={`/admin/mediatheque/${encodeURIComponent(id)}`}>Ouvrir le fichier {id}</Link>
        </li>
      ))}
    </ul>
  );
}

/** State, preview and publication of a content. Forms of their own: they work without JavaScript. */
export function PublicationPanel(props: PublicationPanelProps) {
  const { status, publishedAt, missingAltText, missingTranscript } = props;
  const isDraft = status === 'DRAFT';
  return (
    <section
      aria-labelledby="publication-title"
      className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm"
    >
      <h2 id="publication-title" className="text-xl">
        Publication
      </h2>
      <p className="m-0 flex flex-wrap items-center gap-2">
        <PublicationBadge status={status} />
        {publishedAt && !isDraft ? (
          <span className="text-sm">
            {status === 'SCHEDULED' ? 'Paraîtra le' : 'Depuis le'} {formatMoment(publishedAt)}
          </span>
        ) : null}
      </p>
      <Link href={props.previewHref} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
        Aperçu
      </Link>

      {missingAltText.length > 0 ? (
        <Callout tone="danger" title="Ces images n’ont pas de texte alternatif">
          <p className="m-0">Écrivez-le dans la médiathèque, ou marquez l’image décorative dans le contenu.</p>
          <FileLinks ids={missingAltText} />
        </Callout>
      ) : null}
      {missingTranscript.length > 0 ? (
        <Callout tone="danger" title="Ces enregistrements sonores n’ont pas de transcription">
          <p className="m-0">Écrivez-la dans la médiathèque, pour qui ne peut pas les entendre.</p>
          <FileLinks ids={missingTranscript} />
        </Callout>
      ) : null}

      <form action={props.publish} className="flex flex-col gap-3">
        <Input
          label={isDraft ? 'Date de publication' : 'Changer la date de publication'}
          name="publishedAt"
          id="publishedAt"
          type="datetime-local"
          hint="Heure de Paris. Laissez vide pour publier tout de suite&nbsp;; une date à venir programme la publication."
          defaultValue={publishedAt && !isDraft ? parisLocal(publishedAt) : ''}
          optional
        />
        <Button type="submit" size="lg" className="self-start">
          {isDraft ? 'Publier' : 'Publier à cette date'}
        </Button>
      </form>
      {isDraft ? null : (
        <form action={props.unpublish}>
          <Button type="submit" variant="outline" size="lg">
            Repasser en brouillon
          </Button>
        </form>
      )}
    </section>
  );
}
