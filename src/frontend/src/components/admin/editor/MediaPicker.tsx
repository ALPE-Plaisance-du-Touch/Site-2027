'use client';

import { useState } from 'react';
import { formatIcon } from '@/components/content/file-formats';
import { mediaSources } from '@/components/content/media-sources';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import type { Media, MediaKind } from '@/lib/api-types';
import { Dialog } from './Dialog';

interface MediaPickerProps {
  kind: MediaKind | null;
  library: Media[];
  onPick: (media: Media) => void;
  onClose: () => void;
}

const TITLES: Record<MediaKind, string> = {
  IMAGE: 'Choisir une image',
  DOCUMENT: 'Choisir un document',
  AUDIO: 'Choisir un enregistrement sonore',
};

/** Chooses a file of the library, the latest first. New files are added from « Médiathèque ». */
export function MediaPicker({ kind, library, onPick, onClose }: MediaPickerProps) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const files = library.filter(
    (media) =>
      media.kind === kind &&
      (!term || `${media.fileName} ${media.altText ?? ''} ${media.caption ?? ''}`.toLowerCase().includes(term)),
  );
  const isImage = kind === 'IMAGE';

  return (
    <Dialog title={kind ? TITLES[kind] : ''} open={kind !== null} onClose={onClose}>
      <p className="m-0 text-sm">
        Un fichier absent de la liste s’ajoute d’abord dans la{' '}
        <a href="/admin/mediatheque" target="_blank">
          médiathèque<span className="sr-only"> (nouvel onglet)</span>
        </a>
        .
      </p>
      <div className="flex flex-col gap-2">
        <label htmlFor="media-picker-search" className="text-sm font-bold text-strong">
          Rechercher
        </label>
        <input
          id="media-picker-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-h-control-lg w-full rounded-md border border-line-control bg-white px-4 text-base"
        />
      </div>
      {files.length === 0 ? (
        <p className="m-0">Aucun fichier à proposer.</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {files.map((media) => (
            <li key={media.id}>
              <button
                type="button"
                onClick={() => onPick(media)}
                className="flex w-full cursor-pointer flex-col gap-2 rounded-md border border-line-subtle bg-card p-2 text-left hover:border-primary"
              >
                <span className="flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-sm bg-page-muted">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img {...mediaSources(media)} sizes="240px" alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon icon={formatIcon(media.contentType)} className="h-10 text-muted" />
                  )}
                </span>
                <span className="text-sm font-bold wrap-anywhere text-strong">{media.fileName}</span>
                {isImage && !media.altText ? <Badge tone="warning">Texte alternatif manquant</Badge> : null}
                {media.kind === 'AUDIO' && !media.transcript ? <Badge tone="warning">Transcription manquante</Badge> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
