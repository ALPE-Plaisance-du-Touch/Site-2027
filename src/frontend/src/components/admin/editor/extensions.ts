import { Node, mergeAttributes, type Extensions } from '@tiptap/core';
import { Blockquote } from '@tiptap/extension-blockquote';
import { ListItem } from '@tiptap/extension-list';
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import type { Media } from '@/lib/api-types';
import { isAllowedHref } from '@/lib/rich-content';
import { AudioView, ButtonView, CalloutView, DocumentView, ImageView } from './NodeViews';

/**
 * The editor's schema is the closed list of blocks of the API (src/backend/src/content/
 * rich-content.ts): whatever is pasted or typed outside it is dropped, never stored.
 */

// Lists, quotes, callouts and table cells hold text, as the API allows: no image or table inside.
const TEXT_BLOCKS = '(paragraph | bulletList | orderedList)+';

export interface LibraryOptions {
  /** The files the views describe: thumbnail, alt text, name. */
  library: Media[];
}

/** An image of the library, with its caption; decorative when it only adds to the look. */
const Image = Node.create<LibraryOptions>({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({ library: [] }),
  addAttributes: () => ({
    mediaId: { default: null },
    caption: { default: null },
    decorative: { default: false },
  }),
  // Only our own figures: an image pasted from elsewhere is not in the library.
  parseHTML: () => [
    {
      tag: 'figure[data-media-id]',
      getAttrs: (element) => ({ mediaId: element.getAttribute('data-media-id') }),
    },
  ],
  renderHTML: ({ HTMLAttributes }) => ['figure', { 'data-media-id': HTMLAttributes.mediaId }],
  addNodeView: () => ReactNodeViewRenderer(ImageView),
});

/** A document of the library to download, under a label of its own. */
const Document = Node.create<LibraryOptions>({
  name: 'document',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({ library: [] }),
  addAttributes: () => ({ mediaId: { default: null }, label: { default: null } }),
  parseHTML: () => [{ tag: 'p[data-document-id]' }],
  renderHTML: ({ HTMLAttributes }) => ['p', { 'data-document-id': HTMLAttributes.mediaId }],
  addNodeView: () => ReactNodeViewRenderer(DocumentView),
});

/** A recording of the library, played in the page, under a title of its own. */
const Audio = Node.create<LibraryOptions>({
  name: 'audio',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({ library: [] }),
  addAttributes: () => ({ mediaId: { default: null }, title: { default: null } }),
  parseHTML: () => [{ tag: 'p[data-audio-id]' }],
  renderHTML: ({ HTMLAttributes }) => ['p', { 'data-audio-id': HTMLAttributes.mediaId }],
  addNodeView: () => ReactNodeViewRenderer(AudioView),
});

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: TEXT_BLOCKS,
  defining: true,
  addAttributes: () => ({ tone: { default: 'info' }, title: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-callout]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes({ 'data-callout': HTMLAttributes.tone }), 0],
  addNodeView: () => ReactNodeViewRenderer(CalloutView),
});

const Button = Node.create({
  name: 'button',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ label: { default: null }, href: { default: null } }),
  parseHTML: () => [{ tag: 'p[data-button]' }],
  renderHTML: () => ['p', { 'data-button': '' }],
  addNodeView: () => ReactNodeViewRenderer(ButtonView),
});

/** Two or three columns side by side, one under the other on a phone. Never nested. */
const Columns = Node.create({
  name: 'columns',
  group: 'section',
  content: 'column{2,3}',
  isolating: true,
  parseHTML: () => [{ tag: 'div[data-columns]' }],
  renderHTML: () => ['div', { 'data-columns': '', class: 'editor-columns' }, 0],
});

const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  parseHTML: () => [{ tag: 'div[data-column]' }],
  renderHTML: () => ['div', { 'data-column': '', class: 'editor-column' }, 0],
});

/** Spans only: the site aligns cells itself, so a pasted alignment is dropped. */
function cellAttributes(this: { parent?: (() => Record<string, unknown>) | null }) {
  const { colspan, rowspan, colwidth } = this.parent?.() ?? {};
  return { colspan, rowspan, colwidth };
}

/** Columns sit at the top level only. */
const Doc = Node.create({ name: 'doc', topNode: true, content: '(block | section)+' });

export function editorExtensions(library: Media[]): Extensions {
  return [
    StarterKit.configure({
      document: false,
      blockquote: false,
      listItem: false,
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      strike: false,
      underline: false,
      horizontalRule: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        HTMLAttributes: { target: null, rel: null, class: null },
        // As the API: https, mailto or a page of the site. Anything else is dropped, text kept.
        isAllowedUri: (url) => isAllowedHref(url),
      },
    }),
    Doc,
    Blockquote.extend({ content: TEXT_BLOCKS }),
    ListItem.extend({ content: 'paragraph (paragraph | bulletList | orderedList)*' }),
    TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
    TableCell.extend({ content: TEXT_BLOCKS, addAttributes: cellAttributes }),
    TableHeader.extend({ content: TEXT_BLOCKS, addAttributes: cellAttributes }),
    Image.configure({ library }),
    Document.configure({ library }),
    Audio.configure({ library }),
    Callout,
    Button,
    Columns,
    Column,
  ];
}
