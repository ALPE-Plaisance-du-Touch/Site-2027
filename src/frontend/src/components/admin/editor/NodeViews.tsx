'use client';

import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { useId, type KeyboardEvent } from 'react';
import { formatIcon } from '@/components/content/file-formats';
import { fileUrl, mediaSources } from '@/components/content/media-sources';
import { Icon } from '@/components/ui/Icon';
import type { Media } from '@/lib/api-types';
import { CALLOUT_TONES } from '@/lib/rich-content';

/**
 * What the editor shows of each block of its own, with the fields that describe it. These
 * fields are not part of the page form: they have no name, and Enter does not send the form.
 */

const FIELD =
  'min-h-control-md w-full rounded-md border border-line-control bg-white px-3 text-base text-strong';
const LABEL = 'text-sm font-bold text-strong';
const STRIP = 'flex flex-col gap-3 rounded-b-md border border-line-subtle bg-card-muted p-3';

/** Enter in a field of a block would send the whole page. */
const keepEnter = (event: KeyboardEvent) => {
  if (event.key === 'Enter') event.preventDefault();
};

const libraryOf = (props: ReactNodeViewProps) =>
  (props.extension.options as { library: Media[] }).library;

const textOrNull = (value: string) => (value.trim() ? value : null);

function Frame({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  return (
    <NodeViewWrapper
      className={`my-4 rounded-md ${selected ? 'outline-2 outline-primary outline-offset-2 outline-solid' : ''}`}
    >
      {children}
    </NodeViewWrapper>
  );
}

export function ImageView(props: ReactNodeViewProps) {
  const id = useId();
  const { mediaId, caption, decorative } = props.node.attrs as {
    mediaId: string;
    caption: string | null;
    decorative: boolean;
  };
  const media = libraryOf(props).find((each) => each.id === mediaId);
  return (
    <Frame selected={props.selected}>
      <div contentEditable={false} className="flex flex-col">
        {media ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...mediaSources(media)}
            sizes="760px"
            width={media.width ?? undefined}
            height={media.height ?? undefined}
            alt={decorative ? '' : (media.altText ?? '')}
            className="h-auto w-full rounded-t-md"
            draggable={false}
          />
        ) : (
          <p className="m-0 rounded-t-md bg-warning-soft p-3 text-sm text-warning">
            Ce fichier n’est plus dans la médiathèque ({mediaId}).
          </p>
        )}
        <div className={STRIP}>
          <p className="m-0 text-sm">
            <span className="font-bold text-strong">Texte alternatif&nbsp;: </span>
            {media?.altText ? (
              media.altText
            ) : (
              <span className="font-bold text-warning">manquant.</span>
            )}{' '}
            <a href={`/admin/mediatheque/${encodeURIComponent(mediaId)}`} target="_blank">
              {media?.altText ? 'Le modifier dans la médiathèque' : 'L’écrire dans la médiathèque'}
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={decorative}
              onChange={(event) => props.updateAttributes({ decorative: event.target.checked })}
              className="mt-1 h-5 w-5 accent-primary"
            />
            Image décorative&nbsp;: elle n’apporte rien au texte, et sera ignorée par les lecteurs d’écran
          </label>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-caption`} className={LABEL}>
              Légende <span className="font-regular text-muted">(facultatif)</span>
            </label>
            <input
              id={`${id}-caption`}
              className={FIELD}
              value={caption ?? ''}
              maxLength={500}
              onKeyDown={keepEnter}
              onChange={(event) => props.updateAttributes({ caption: textOrNull(event.target.value) })}
            />
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function DocumentView(props: ReactNodeViewProps) {
  const id = useId();
  const { mediaId, label } = props.node.attrs as { mediaId: string; label: string | null };
  const media = libraryOf(props).find((each) => each.id === mediaId);
  return (
    <Frame selected={props.selected}>
      <div contentEditable={false} className="flex flex-col">
        <p className="m-0 flex items-center gap-2 rounded-t-md border border-b-0 border-line-subtle p-3 font-bold">
          <Icon icon={formatIcon(media?.contentType)} className="h-5 text-muted" />
          {media?.fileName ?? `Fichier absent de la médiathèque (${mediaId})`}
        </p>
        <div className={STRIP}>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-label`} className={LABEL}>
              Texte du lien <span className="font-regular text-muted">(facultatif)</span>
            </label>
            <input
              id={`${id}-label`}
              className={FIELD}
              value={label ?? ''}
              placeholder={media?.fileName}
              maxLength={200}
              onKeyDown={keepEnter}
              onChange={(event) => props.updateAttributes({ label: textOrNull(event.target.value) })}
            />
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function AudioView(props: ReactNodeViewProps) {
  const id = useId();
  const { mediaId, title } = props.node.attrs as { mediaId: string; title: string | null };
  const media = libraryOf(props).find((each) => each.id === mediaId);
  return (
    <Frame selected={props.selected}>
      <div contentEditable={false} className="flex flex-col">
        <div className="flex flex-col gap-3 rounded-t-md border border-b-0 border-line-subtle p-3">
          <p className="m-0 flex items-center gap-2 font-bold">
            <Icon icon={formatIcon(media?.contentType)} className="h-5 text-muted" />
            {media?.fileName ?? `Fichier absent de la médiathèque (${mediaId})`}
          </p>
          {media ? (
            <audio controls preload="none" src={fileUrl(mediaId)} aria-label={`Écouter ${media.fileName}`} className="w-full" />
          ) : null}
        </div>
        <div className={STRIP}>
          <p className="m-0 text-sm">
            <span className="font-bold text-strong">Transcription&nbsp;: </span>
            {media?.transcript ? 'écrite.' : <span className="font-bold text-warning">manquante.</span>}{' '}
            <a href={`/admin/mediatheque/${encodeURIComponent(mediaId)}`} target="_blank">
              {media?.transcript ? 'La modifier dans la médiathèque' : 'L’écrire dans la médiathèque'}
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </p>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-title`} className={LABEL}>
              Titre <span className="font-regular text-muted">(facultatif)</span>
            </label>
            <input
              id={`${id}-title`}
              className={FIELD}
              value={title ?? ''}
              placeholder={media?.fileName}
              maxLength={200}
              onKeyDown={keepEnter}
              onChange={(event) => props.updateAttributes({ title: textOrNull(event.target.value) })}
            />
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function ButtonView(props: ReactNodeViewProps) {
  const id = useId();
  const { label, href } = props.node.attrs as { label: string | null; href: string | null };
  return (
    <Frame selected={props.selected}>
      <div contentEditable={false} className={`${STRIP} rounded-md`}>
        <p className="m-0 text-sm font-bold text-strong">Bouton</p>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-label`} className={LABEL}>
            Texte du bouton
          </label>
          <input
            id={`${id}-label`}
            className={FIELD}
            value={label ?? ''}
            maxLength={100}
            onKeyDown={keepEnter}
            onChange={(event) => props.updateAttributes({ label: textOrNull(event.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-href`} className={LABEL}>
            Adresse
          </label>
          <input
            id={`${id}-href`}
            className={FIELD}
            value={href ?? ''}
            placeholder="https://… ou /association"
            maxLength={2000}
            onKeyDown={keepEnter}
            onChange={(event) => props.updateAttributes({ href: textOrNull(event.target.value) })}
          />
        </div>
      </div>
    </Frame>
  );
}

export function CalloutView(props: ReactNodeViewProps) {
  const id = useId();
  const { tone, title } = props.node.attrs as { tone: string; title: string | null };
  return (
    <NodeViewWrapper className="editor-callout my-4 rounded-md border border-line-subtle" data-tone={tone}>
      <div contentEditable={false} className={`${STRIP} rounded-t-md rounded-b-none border-0`}>
        <p className="m-0 text-sm font-bold text-strong">Encadré</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-tone`} className={LABEL}>
              Ton
            </label>
            <select
              id={`${id}-tone`}
              className={FIELD}
              value={tone}
              onChange={(event) => props.updateAttributes({ tone: event.target.value })}
            >
              {[...CALLOUT_TONES].map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-title`} className={LABEL}>
              Titre <span className="font-regular text-muted">(facultatif)</span>
            </label>
            <input
              id={`${id}-title`}
              className={FIELD}
              value={title ?? ''}
              maxLength={200}
              onKeyDown={keepEnter}
              onChange={(event) => props.updateAttributes({ title: textOrNull(event.target.value) })}
            />
          </div>
        </div>
      </div>
      <NodeViewContent className="p-4" />
    </NodeViewWrapper>
  );
}
