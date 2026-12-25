'use client';

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { Field, FieldError, controlClasses, describedBy } from '@/components/ui/Field';
import type { Media } from '@/lib/api-types';
import type { RichContent } from '@/lib/rich-content';
import { Toolbar } from './Toolbar';
import { editorExtensions } from './extensions';

interface ContentEditorProps {
  label: string;
  initial: RichContent;
  /**
   * The content in Markdown, for writing without JavaScript; null when Markdown cannot hold all
   * of it, so that nothing is lost: the field then starts empty, and empty keeps the content.
   */
  markdown: string | null;
  /** What the Markdown field held when the form came back refused. */
  markdownValue?: string;
  library: Media[];
  error?: string;
  /** Each change, for the autosave. */
  onChange?: () => void;
}

const MARKDOWN_GUIDE =
  'Sans JavaScript, le contenu s’écrit en Markdown\u00a0: ## pour un titre de section, ### pour un sous-titre, **gras**, *italique*, [texte du lien](https://…), une ligne qui commence par - pour une liste.';
const KEPT_GUIDE =
  'Ce contenu contient des blocs que le Markdown ne sait pas écrire (encadré, tableau, colonnes, bouton ou image décorative). Laissez ce champ vide pour le garder tel quel, ou réécrivez ici le contenu entier.';

/**
 * Tiptap once JavaScript runs; before that, and without it, a Markdown field on the same form.
 * The editor sends its JSON in `bodyJson`, the field its text in `bodyMarkdown`.
 */
export function ContentEditor({
  label,
  initial,
  markdown,
  markdownValue,
  library,
  error,
  onChange,
}: ContentEditorProps) {
  const id = useId();
  const editorId = `${id}-editor`;
  const json = useRef<HTMLInputElement>(null);
  const extensions = useMemo(() => editorExtensions(library), [library]);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions,
    content: initial.content.length > 0 ? initial : undefined,
    // Built in the browser only, after hydration; its look comes from our own style sheet.
    immediatelyRender: false,
    injectCSS: false,
    editorProps: {
      attributes: {
        id: editorId,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${id}-label`,
        class: 'editor-surface',
      },
    },
    onUpdate: ({ editor: current }) => {
      if (json.current) json.current.value = JSON.stringify(current.getJSON());
      changed.current?.();
    },
  });

  // The error comes and goes with each submission.
  useEffect(() => {
    if (!editor) return;
    const element = editor.view.dom;
    if (error) {
      element.setAttribute('aria-invalid', 'true');
      element.setAttribute('aria-describedby', `${id}-error`);
    } else {
      element.removeAttribute('aria-invalid');
      element.removeAttribute('aria-describedby');
    }
  }, [editor, error, id]);

  if (!editor) {
    const fieldId = `${id}-markdown`;
    const hint = markdown === null ? KEPT_GUIDE : MARKDOWN_GUIDE;
    return (
      <Field id={fieldId} label={label} hint={hint} error={error}>
        {/* Tells the server that an empty field keeps the content. */}
        {markdown === null ? <input type="hidden" name="bodyKept" value="1" /> : null}
        <textarea
          id={fieldId}
          name="bodyMarkdown"
          rows={16}
          defaultValue={markdownValue ?? markdown ?? ''}
          {...describedBy(fieldId, { hint, error })}
          className={`${controlClasses(Boolean(error))} py-3 font-mono text-sm leading-normal`}
        />
      </Field>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-sm font-bold text-strong">
        {label}
      </span>
      <div>
        <Toolbar editor={editor} library={library} editorId={editorId} />
        <EditorContent editor={editor} />
      </div>
      <input ref={json} type="hidden" name="bodyJson" defaultValue={JSON.stringify(editor.getJSON())} />
      {error ? <FieldError id={id}>{error}</FieldError> : null}
    </div>
  );
}
