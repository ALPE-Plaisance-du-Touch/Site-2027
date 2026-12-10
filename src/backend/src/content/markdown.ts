import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { MarkdownManager } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { ApiError } from '../errors.js';
import {
  MAX_TEXT_LENGTH,
  checkRichContent,
  type RichContent,
  type RichNode,
} from './rich-content.js';

/**
 * Markdown, as sent by the editor without JavaScript and by the import of the old site, turned
 * into the same JSON as the editor writes. Without a DOM, the parser keeps embedded HTML as plain
 * text: it is shown as typed, never read as markup.
 */

// Marks and blocks Markdown knows and the site does not: parsed anyway so that their text is kept.
const parser = new MarkdownManager({
  extensions: [StarterKit.configure({ underline: false }), Image, TableKit],
});

/** The bytes of a file of the library, or one of its copies. */
const MEDIA_ADDRESS = /^\/api\/media\/([A-Za-z0-9_-]{1,64})\/(?:file|\d+)$/;
/** A link to the file itself, which becomes a document to download. */
const MEDIA_FILE = /^\/api\/media\/([A-Za-z0-9_-]{1,64})\/file$/;

const PLAIN_MARKS = new Set(['code', 'strike', 'underline']);

const refuse = (path: string, reason: string) =>
  new ApiError(400, 'invalid_content', `Content refused at ${path}: ${reason}`);

const attr = (node: RichNode, name: string) => node.attrs?.[name];

function toImage(node: RichNode, path: string): RichNode {
  const source = attr(node, 'src');
  const match = typeof source === 'string' ? MEDIA_ADDRESS.exec(source) : null;
  if (!match) throw refuse(path, 'an image must come from the media library');
  const title = attr(node, 'title');
  // Its alt text is the one of the library, where an editor checks it.
  return {
    type: 'image',
    attrs: {
      mediaId: match[1],
      caption: typeof title === 'string' && title.trim() !== '' ? title : null,
      decorative: false,
    },
  };
}

/** A paragraph that holds a link to a library file and nothing else. */
function asDocument(node: RichNode): RichNode | null {
  const [only, ...others] = node.content ?? [];
  if (!only || others.length > 0 || only.type !== 'text' || only.marks?.length !== 1) return null;
  const [mark] = only.marks;
  const href = mark?.type === 'link' ? mark.attrs?.href : null;
  const match = typeof href === 'string' ? MEDIA_FILE.exec(href) : null;
  if (!match) return null;
  return { type: 'document', attrs: { mediaId: match[1], label: only.text?.trim() || null } };
}

function inline(nodes: RichNode[]): RichNode[] {
  return nodes.flatMap((node) => {
    if (node.type !== 'text') return [node];
    if (!node.text) return [];
    const marks = (node.marks ?? [])
      .filter((mark) => !PLAIN_MARKS.has(mark.type))
      .map((mark) =>
        mark.type === 'link' ? { type: 'link', attrs: { href: mark.attrs?.href } } : mark,
      );
    return [marks.length > 0 ? { type: 'text', text: node.text, marks } : { type: 'text', text: node.text }];
  });
}

/** A paragraph cut around the images it holds, which are blocks of their own. */
function splitParagraph(node: RichNode, path: string): RichNode[] {
  const blocks: RichNode[] = [];
  let run: RichNode[] = [];
  const flush = () => {
    const content = inline(run);
    const blank = content.every((child) => child.type === 'text' && child.text?.trim() === '');
    if (!blank) blocks.push({ type: 'paragraph', content });
    run = [];
  };
  for (const [index, child] of (node.content ?? []).entries()) {
    if (child.type === 'image') {
      flush();
      blocks.push(toImage(child, `${path}.content[${index}]`));
    } else {
      run.push(child);
    }
  }
  flush();
  if (blocks.length === 0) return [{ type: 'paragraph' }];
  return blocks;
}

function codeAsParagraph(node: RichNode): RichNode {
  const lines = (node.content ?? []).map((child) => child.text ?? '').join('').split('\n');
  const content = lines.flatMap((line, index): RichNode[] => [
    ...(index > 0 ? [{ type: 'hardBreak' }] : []),
    ...(line ? [{ type: 'text', text: line }] : []),
  ]);
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function normalise(nodes: RichNode[], path: string): RichNode[] {
  return nodes.flatMap((node, index): RichNode[] => {
    const nodePath = `${path}.content[${index}]`;
    switch (node.type) {
      case 'horizontalRule':
        return [];
      case 'codeBlock':
        return [codeAsParagraph(node)];
      case 'image':
        return [toImage(node, nodePath)];
      case 'paragraph': {
        const document = asDocument(node);
        return document ? [document] : splitParagraph(node, nodePath);
      }
      case 'heading':
        return [{ ...node, content: inline(node.content ?? []) }];
      default:
        return [node.content ? { ...node, content: normalise(node.content, nodePath) } : node];
    }
  });
}

export function markdownToRichContent(markdown: string): RichContent {
  // Markup takes room too, but not that much: no need to parse what will be refused.
  if (markdown.length > 2 * MAX_TEXT_LENGTH) {
    throw refuse('document', `the content holds more than ${MAX_TEXT_LENGTH} characters`);
  }
  let parsed;
  try {
    parsed = parser.parse(markdown) as RichNode;
  } catch {
    throw new ApiError(400, 'invalid_content', 'The Markdown text could not be read');
  }
  return checkRichContent({ type: 'doc', content: normalise(parsed.content ?? [], 'document') });
}
