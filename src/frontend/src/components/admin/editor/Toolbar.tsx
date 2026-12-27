'use client';

import {
  faArrowRotateLeft,
  faArrowRotateRight,
  faBold,
  faCircleInfo,
  faFileLines,
  faHandPointer,
  faHeading,
  faImage,
  faItalic,
  faLink,
  faListOl,
  faListUl,
  faQuoteRight,
  faTable,
  faTableColumns,
  faVolumeHigh,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';
import { useEditorState, type Editor } from '@tiptap/react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { Media, MediaKind } from '@/lib/api-types';
import { isAllowedHref } from '@/lib/rich-content';
import { Dialog } from './Dialog';
import { MediaPicker } from './MediaPicker';

interface ToolbarProps {
  editor: Editor;
  library: Media[];
  editorId: string;
}

const BUTTON =
  'inline-flex h-control-lg min-w-control-lg shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-transparent px-2 text-sm font-bold text-link hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-45 aria-pressed:border-primary aria-pressed:bg-brand-soft';

const FIELD = 'min-h-control-lg w-full rounded-md border border-line-control bg-white px-4 text-base text-strong';
const ADDRESS_HINT =
  'Une adresse en https://, une adresse e-mail en mailto:, ou une page du site qui commence par /.';

type LinkForm = {
  kind: 'link' | 'button';
  href: string;
  label: string;
  error?: string;
  /** The selection when the dialog opened: the focus moves to the dialog, and back. */
  range: { from: number; to: number };
};

/**
 * The toolbar « Mise en forme »: one tab stop, then the arrow keys from button to button, as
 * screen reader users expect of a toolbar. Each button says what it does and whether it is on.
 */
export function Toolbar({ editor, library, editorId }: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      h2: current.isActive('heading', { level: 2 }),
      h3: current.isActive('heading', { level: 3 }),
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      link: current.isActive('link'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      inTable: current.isActive('table'),
      canColumns: current.can().insertContent(COLUMNS),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });
  const [picker, setPicker] = useState<MediaKind | null>(null);
  const [linkForm, setLinkForm] = useState<LinkForm | null>(null);
  const [focused, setFocused] = useState(0);
  const bar = useRef<HTMLDivElement>(null);

  const chain = () => editor.chain().focus();

  function move(event: KeyboardEvent) {
    const buttons = [...(bar.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % buttons.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + buttons.length) % buttons.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  }

  const selection = () => ({ from: editor.state.selection.from, to: editor.state.selection.to });

  function openLink() {
    const href = String(editor.getAttributes('link').href ?? '');
    setLinkForm({ kind: 'link', href, label: '', range: selection() });
  }

  function applyLink(form: LinkForm) {
    const href = form.href.trim();
    const back = () => chain().setTextSelection(form.range);
    if (form.kind === 'link' && href === '') {
      back().extendMarkRange('link').unsetLink().run();
      setLinkForm(null);
      return;
    }
    if (!isAllowedHref(href)) {
      setLinkForm({ ...form, error: `Cette adresse n’est pas acceptée. ${ADDRESS_HINT}` });
      return;
    }
    if (form.kind === 'button') {
      const label = form.label.trim();
      if (!label) {
        setLinkForm({ ...form, error: 'Écrivez le texte du bouton.' });
        return;
      }
      back().insertContent({ type: 'button', attrs: { label, href } }).run();
    } else if (form.range.from === form.range.to && !state.link) {
      // No text chosen: the address becomes the text of the link.
      back().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      // The cursor then goes after the link, so that what is typed next does not replace it.
      back().extendMarkRange('link').setLink({ href }).setTextSelection(form.range.to).run();
    }
    setLinkForm(null);
  }

  function pick(media: Media) {
    if (media.kind === 'IMAGE') {
      chain().insertContent({ type: 'image', attrs: { mediaId: media.id, caption: null, decorative: false } }).run();
    } else if (media.kind === 'AUDIO') {
      chain().insertContent({ type: 'audio', attrs: { mediaId: media.id, title: null } }).run();
    } else {
      chain().insertContent({ type: 'document', attrs: { mediaId: media.id, label: null } }).run();
    }
    setPicker(null);
  }

  const tools: { label: string; icon: IconDefinition; run: () => void; pressed?: boolean; disabled?: boolean }[][] = [
    [
      { label: 'Titre de section', icon: faHeading, pressed: state.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
      { label: 'Sous-titre', icon: faHeading, pressed: state.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
      { label: 'Gras', icon: faBold, pressed: state.bold, run: () => chain().toggleBold().run() },
      { label: 'Italique', icon: faItalic, pressed: state.italic, run: () => chain().toggleItalic().run() },
      { label: 'Lien', icon: faLink, pressed: state.link, run: openLink },
      { label: 'Liste à puces', icon: faListUl, pressed: state.bulletList, run: () => chain().toggleBulletList().run() },
      { label: 'Liste numérotée', icon: faListOl, pressed: state.orderedList, run: () => chain().toggleOrderedList().run() },
      { label: 'Citation', icon: faQuoteRight, pressed: state.blockquote, run: () => chain().toggleBlockquote().run() },
    ],
    [
      { label: 'Image', icon: faImage, run: () => setPicker('IMAGE') },
      { label: 'Document à télécharger', icon: faFileLines, run: () => setPicker('DOCUMENT') },
      { label: 'Enregistrement sonore', icon: faVolumeHigh, run: () => setPicker('AUDIO') },
      { label: 'Encadré', icon: faCircleInfo, run: () => chain().insertContent(CALLOUT).run() },
      { label: 'Tableau', icon: faTable, run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { label: 'Deux colonnes', icon: faTableColumns, disabled: !state.canColumns, run: () => chain().insertContent(COLUMNS).run() },
      { label: 'Bouton', icon: faHandPointer, run: () => setLinkForm({ kind: 'button', href: '', label: '', range: selection() }) },
    ],
    [
      { label: 'Annuler', icon: faArrowRotateLeft, disabled: !state.canUndo, run: () => chain().undo().run() },
      { label: 'Rétablir', icon: faArrowRotateRight, disabled: !state.canRedo, run: () => chain().redo().run() },
    ],
  ];
  const flat = tools.flat();

  return (
    <>
      <div
        ref={bar}
        role="toolbar"
        aria-label="Mise en forme"
        aria-controls={editorId}
        onKeyDown={move}
        className="flex flex-wrap gap-1 rounded-t-md border border-b-0 border-line-control bg-card p-1"
      >
        {tools.map((group, groupIndex) => (
          <div key={groupIndex} className="flex flex-wrap gap-1 border-r border-line-subtle pr-1 last:border-r-0">
            {group.map((tool) => {
              const index = flat.indexOf(tool);
              return (
                <button
                  key={tool.label}
                  type="button"
                  aria-label={tool.label}
                  title={tool.label}
                  aria-pressed={tool.pressed === undefined ? undefined : tool.pressed}
                  disabled={tool.disabled}
                  tabIndex={index === focused ? 0 : -1}
                  onFocus={() => setFocused(index)}
                  // The editor keeps the focus, and its selection, when a button is pressed.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={tool.run}
                  className={BUTTON}
                >
                  <Icon icon={tool.icon} className={tool.label === 'Sous-titre' ? 'h-3' : 'h-4'} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {state.inTable ? (
        <div role="group" aria-label="Tableau" className="flex flex-wrap gap-2 border border-b-0 border-line-control bg-card-muted p-2">
          <Button size="sm" variant="outline" onClick={() => chain().addRowAfter().run()}>
            Ajouter une ligne
          </Button>
          <Button size="sm" variant="outline" onClick={() => chain().addColumnAfter().run()}>
            Ajouter une colonne
          </Button>
          <Button size="sm" variant="outline" onClick={() => chain().deleteRow().run()}>
            Retirer la ligne
          </Button>
          <Button size="sm" variant="outline" onClick={() => chain().deleteColumn().run()}>
            Retirer la colonne
          </Button>
          <Button size="sm" variant="outline" onClick={() => chain().deleteTable().run()}>
            Retirer le tableau
          </Button>
        </div>
      ) : null}

      <MediaPicker kind={picker} library={library} onPick={pick} onClose={() => setPicker(null)} />

      <Dialog
        title={linkForm?.kind === 'button' ? 'Ajouter un bouton' : 'Lien'}
        open={linkForm !== null}
        onClose={() => setLinkForm(null)}
      >
        {linkForm ? (
          <div className="flex flex-col gap-4">
            {linkForm.kind === 'button' ? (
              <div className="flex flex-col gap-2">
                <label htmlFor="link-label" className="text-sm font-bold text-strong">
                  Texte du bouton
                </label>
                <input
                  id="link-label"
                  value={linkForm.label}
                  maxLength={100}
                  onChange={(event) => setLinkForm({ ...linkForm, label: event.target.value })}
                  className={FIELD}
                />
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <label htmlFor="link-href" className="text-sm font-bold text-strong">
                Adresse
              </label>
              <p id="link-href-hint" className="m-0 text-sm text-muted">
                {ADDRESS_HINT}
                {linkForm.kind === 'link' ? ' Laissez vide pour retirer le lien.' : ''}
              </p>
              <input
                id="link-href"
                value={linkForm.href}
                maxLength={2000}
                autoFocus
                aria-invalid={linkForm.error ? true : undefined}
                aria-describedby={linkForm.error ? 'link-href-error link-href-hint' : 'link-href-hint'}
                onChange={(event) => setLinkForm({ ...linkForm, href: event.target.value, error: undefined })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyLink(linkForm);
                  }
                }}
                className={FIELD}
              />
              {linkForm.error ? (
                <p id="link-href-error" className="m-0 text-sm font-semibold text-danger">
                  {linkForm.error}
                </p>
              ) : null}
            </div>
            <Button size="lg" className="self-start" onClick={() => applyLink(linkForm)}>
              {linkForm.kind === 'button' ? 'Ajouter le bouton' : 'Appliquer'}
            </Button>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

const CALLOUT = { type: 'callout', attrs: { tone: 'info', title: null }, content: [{ type: 'paragraph' }] };
const COLUMNS = {
  type: 'columns',
  content: [
    { type: 'column', content: [{ type: 'paragraph' }] },
    { type: 'column', content: [{ type: 'paragraph' }] },
  ],
};
