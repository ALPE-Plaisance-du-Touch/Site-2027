/**
 * Rich content as the API stores it: Tiptap JSON from a closed list of blocks, checked by the
 * backend (src/backend/src/content/rich-content.ts), which has the last word.
 */

export interface RichMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  marks?: RichMark[];
  text?: string;
}

export interface RichContent {
  type: 'doc';
  content: RichNode[];
}

export const EMPTY_CONTENT: RichContent = { type: 'doc', content: [] };

export const CALLOUT_TONES = new Map([
  ['info', 'Information'],
  ['success', 'Réussite'],
  ['warning', 'Attention'],
  ['danger', 'Important'],
]);

/** A link leads to a secure site, an e-mail address or a page of this site, as the API requires. */
export function isAllowedHref(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false;
  if (value.startsWith('/')) return /^\/(?!\/)[^\s\\]*$/.test(value);
  if (/^mailto:[^\s@]+@[^\s@]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== '' && !/\s/.test(value);
  } catch {
    return false;
  }
}

/** True when a content holds nothing but empty paragraphs, as an untouched editor gives. */
export function isEmptyContent(content: unknown): boolean {
  if (typeof content !== 'object' || content === null) return false;
  const nodes = (content as RichContent).content ?? [];
  return nodes.every((node) => node.type === 'paragraph' && !node.content?.length);
}

/** Every node of a content, depth first. */
export function* walk(nodes: RichNode[] = []): Generator<RichNode> {
  for (const node of nodes) {
    yield node;
    yield* walk(node.content);
  }
}

/** The files a content shows or offers, each once. */
export function mediaIdsOf(content: RichContent): string[] {
  const ids = [...walk(content.content)]
    .filter(({ type }) => type === 'image' || type === 'document' || type === 'audio')
    .map(({ attrs }) => attrs?.mediaId)
    .filter((id): id is string => typeof id === 'string');
  return [...new Set(ids)];
}

// ---------------------------------------------------------------------------------------------
// Markdown, for writing without JavaScript. Only what Markdown can say round-trips; a content
// holding anything else is not offered as Markdown, so that it is never lost on save.
// ---------------------------------------------------------------------------------------------

const escape = (text: string) =>
  text.replace(/([\\`*_[\]<>])/g, '\\$1').replace(/^(\s*)([#>+-]|\d+\.)(\s)/gm, '$1\\$2$3');

class NotMarkdown extends Error {}

function inline(nodes: RichNode[] = []): string {
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\\\n';
      if (node.type !== 'text' || !node.text) throw new NotMarkdown();
      let text = escape(node.text);
      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') text = `**${text}**`;
        else if (mark.type === 'italic') text = `*${text}*`;
        else if (mark.type === 'link') text = `[${text}](${String(mark.attrs?.href)})`;
        else throw new NotMarkdown();
      }
      return text;
    })
    .join('');
}

const indent = (text: string, by: string) =>
  text
    .split('\n')
    .map((line, index) => (index === 0 || line === '' ? line : `${by}${line}`))
    .join('\n');

function block(node: RichNode): string {
  const attrs = node.attrs ?? {};
  switch (node.type) {
    case 'paragraph':
      return inline(node.content);
    case 'heading':
      return `${'#'.repeat(Number(attrs.level))} ${inline(node.content)}`;
    case 'blockquote':
      if (attrs.author) throw new NotMarkdown();
      return blocks(node.content)
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    case 'bulletList':
    case 'orderedList': {
      const start = Number(attrs.start ?? 1);
      return (node.content ?? [])
        .map((item, index) => {
          const marker = node.type === 'bulletList' ? '-' : `${start + index}.`;
          return `${marker} ${indent(blocks(item.content), ' '.repeat(marker.length + 1))}`;
        })
        .join('\n');
    }
    case 'image': {
      // A decorative image has no way to say so in Markdown.
      if (attrs.decorative) throw new NotMarkdown();
      const caption = attrs.caption ? ` "${String(attrs.caption).replace(/"/g, '\\"')}"` : '';
      return `![](/api/media/${String(attrs.mediaId)}/file${caption})`;
    }
    case 'document':
      return `[${escape(String(attrs.label ?? 'Télécharger'))}](/api/media/${String(attrs.mediaId)}/file)`;
    default:
      throw new NotMarkdown();
  }
}

function blocks(nodes: RichNode[] = []): string {
  return nodes.map(block).join('\n\n');
}

/** The content written in Markdown, or null when Markdown cannot hold all of it. */
export function toMarkdown(content: RichContent): string | null {
  try {
    return blocks(content.content);
  } catch (error) {
    if (error instanceof NotMarkdown) return null;
    throw error;
  }
}
