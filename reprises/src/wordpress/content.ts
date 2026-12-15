import { defaultTreeAdapter as tree, parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

/**
 * The HTML of a WordPress body turned into the site's rich content: the same Tiptap JSON as its
 * editor writes, limited to its closed list of blocks. Nothing is dropped silently: what has no
 * equivalent is counted in `problems`, in words that never quote the content.
 */

export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  marks?: Mark[];
  text?: string;
}

interface Mark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichContent {
  type: 'doc';
  content: RichNode[];
}

/** Where a link leads on the new site, and what an editor should know about it. */
export interface ResolvedLink {
  href: string | null;
  /** The library file behind the link, when it is a document. */
  documentId?: string;
  problem?: string;
}

export interface Resolver {
  image: (url: string) => string | null;
  link: (href: string) => ResolvedLink;
}

export interface Converted {
  content: RichContent;
  problems: Map<string, number>;
}

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.ChildNode;

const MARKS: Record<string, string> = { strong: 'bold', b: 'bold', em: 'italic', i: 'italic' };
const INLINE = new Set(['a', 'abbr', 'b', 'cite', 'code', 'del', 'em', 'font', 'i', 'ins', 'kbd', 'label', 'mark', 'q', 's', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'u']);
const CONTAINERS = new Set(['address', 'article', 'aside', 'center', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer', 'header', 'main', 'p', 'pre', 'section', 'summary']);
// Nothing a visitor reads: a lazy image has its copy in `noscript`, an icon is decoration.
const IGNORED = new Set(['hr', 'link', 'meta', 'noscript', 'style', 'svg', 'template', 'title']);
const FORM = new Set(['button', 'fieldset', 'form', 'input', 'select', 'textarea']);
const TEXT_BLOCKS = new Set(['paragraph', 'bulletList', 'orderedList']);

const MAX_BUTTON_LABEL = 100;
const MAX_DOCUMENT_LABEL = 200;
const MAX_CAPTION = 500;

const attr = (element: Element, name: string) => element.attrs.find((one) => one.name === name)?.value;
const hasClass = (element: Element, name: string) => (attr(element, 'class') ?? '').split(/\s+/).includes(name);

/** The address of an image, behind the placeholder of lazy loading when there is one. */
function imageUrl(element: Element): string | null {
  const url = [attr(element, 'data-orig-src'), attr(element, 'data-src'), attr(element, 'src')].find(
    (value) => value && !value.startsWith('data:'),
  );
  return url ?? null;
}

function* elements(nodes: Node[]): Generator<Element> {
  for (const node of nodes) {
    if (!tree.isElementNode(node) || IGNORED.has(node.tagName) || node.tagName === 'form') continue;
    yield node;
    yield* elements(node.childNodes);
  }
}

/** The images and links of a body, to copy its files before it is converted. */
export function filesIn(html: string): { images: { url: string; alt: string }[]; links: string[] } {
  const images: { url: string; alt: string }[] = [];
  const links: string[] = [];
  for (const element of elements(parseFragment(html).childNodes)) {
    if (element.tagName === 'img') {
      const url = imageUrl(element);
      if (url) images.push({ url, alt: attr(element, 'alt')?.trim() ?? '' });
    }
    const href = element.tagName === 'a' ? attr(element, 'href') : undefined;
    if (href) links.push(href);
  }
  return { images, links };
}

/** Spaces as a browser shows them: one between words, none at the ends of a line. */
function tidy(nodes: RichNode[]): RichNode[] {
  const out: RichNode[] = [];
  let atLineStart = true;
  const trimEnd = () => {
    for (let last = out.at(-1); last?.type === 'text'; last = out.at(-1)) {
      last.text = last.text!.replace(/[  ]+$/, '');
      if (last.text) return;
      out.pop();
    }
  };
  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      trimEnd();
      if (out.length > 0) out.push(node);
      atLineStart = true;
      continue;
    }
    const text = atLineStart ? node.text!.replace(/^[  ]+/, '') : node.text!;
    if (!text) continue;
    out.push({ ...node, text });
    atLineStart = / $/.test(text);
  }
  trimEnd();
  while (out.at(-1)?.type === 'hardBreak') {
    out.pop();
    trimEnd();
  }
  return out;
}

export function convert(html: string, resolver: Resolver): Converted {
  const problems = new Map<string, number>();
  const problem = (what: string) => problems.set(what, (problems.get(what) ?? 0) + 1);

  const isLayout = (element: Element): boolean =>
    element.childNodes.some(
      (node) =>
        tree.isElementNode(node) &&
        !IGNORED.has(node.tagName) &&
        node.tagName !== 'br' &&
        (!INLINE.has(node.tagName) || isLayout(node)),
    );

  const plain = (nodes: Node[]): string =>
    nodes
      .map((node) => (tree.isTextNode(node) ? node.value : tree.isElementNode(node) && !IGNORED.has(node.tagName) ? plain(node.childNodes) : ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();

  const withMark = (marks: Mark[], mark: Mark) => [...marks.filter(({ type }) => type !== mark.type), mark];

  /** The marks inside an inline element; a link that leads nowhere leaves its text. */
  const marksIn = (element: Element, marks: Mark[]): Mark[] => {
    if (element.tagName === 'a') {
      const href = attr(element, 'href');
      if (!href) return marks;
      const link = resolver.link(href);
      if (link.problem) problem(link.problem);
      return link.href ? withMark(marks, { type: 'link', attrs: { href: link.href } }) : marks;
    }
    const type = MARKS[element.tagName];
    return type ? withMark(marks, { type }) : marks;
  };

  const image = (element: Element, caption: string | null): RichNode[] => {
    const url = imageUrl(element);
    const mediaId = url ? resolver.image(url) : null;
    if (!mediaId) {
      problem('image not in the library');
      return [];
    }
    return [{ type: 'image', attrs: { mediaId, caption: caption?.slice(0, MAX_CAPTION) || null, decorative: false } }];
  };

  const button = (label: string, link: ResolvedLink): RichNode => {
    if (link.href && label && label.length <= MAX_BUTTON_LABEL) return { type: 'button', attrs: { label, href: link.href } };
    const text: RichNode = { type: 'text', text: label || 'En savoir plus' };
    return { type: 'paragraph', content: [link.href ? { ...text, marks: [{ type: 'link', attrs: { href: link.href } }] } : text] };
  };

  /** What fits in a list item or a cell, and what must follow it instead. */
  const split = (nodes: RichNode[]): [kept: RichNode[], after: RichNode[]] => {
    const texts = nodes.map((node) => (node.type === 'heading' ? { type: 'paragraph', content: node.content ?? [] } : node));
    return [texts.filter(({ type }) => TEXT_BLOCKS.has(type)), texts.filter(({ type }) => !TEXT_BLOCKS.has(type))];
  };

  const list = (element: Element, marks: Mark[]): RichNode[] => {
    const items: RichNode[] = [];
    const after: RichNode[] = [];
    for (const child of element.childNodes) {
      if (!tree.isElementNode(child)) continue;
      const [kept, hoisted] = split(child.tagName === 'li' ? blocks(child.childNodes, marks) : blocks([child], marks));
      after.push(...hoisted);
      if (kept.length === 0) continue;
      const previous = items.at(-1);
      if (child.tagName !== 'li' && previous) previous.content!.push(...kept);
      else items.push({ type: 'listItem', content: kept });
    }
    if (items.length === 0) return after;
    return [{ type: element.tagName === 'ol' ? 'orderedList' : 'bulletList', content: items }, ...after];
  };

  const table = (element: Element): RichNode[] => {
    const after: RichNode[] = [];
    const rows: RichNode[] = [];
    for (const row of elements(element.childNodes)) {
      if (row.tagName !== 'tr') continue;
      const cells: RichNode[] = [];
      for (const cell of row.childNodes) {
        if (!tree.isElementNode(cell) || (cell.tagName !== 'td' && cell.tagName !== 'th')) continue;
        const [kept, hoisted] = split(blocks(cell.childNodes, []));
        after.push(...hoisted);
        const spans = Object.fromEntries(
          (['colspan', 'rowspan'] as const).flatMap((name) => {
            const value = Number(attr(cell, name));
            return Number.isInteger(value) && value > 1 ? [[name, value]] : [];
          }),
        );
        cells.push({
          type: cell.tagName === 'th' ? 'tableHeader' : 'tableCell',
          ...(Object.keys(spans).length > 0 && { attrs: spans }),
          content: kept.length > 0 ? kept : [{ type: 'paragraph' }],
        });
      }
      if (cells.length > 0) rows.push({ type: 'tableRow', content: cells });
    }
    return rows.length > 0 ? [{ type: 'table', content: rows }, ...after] : after;
  };

  const figure = (element: Element, marks: Mark[]): RichNode[] => {
    const isCaption = (node: Node) => tree.isElementNode(node) && node.tagName === 'figcaption';
    const captions = element.childNodes.filter(isCaption);
    const content = blocks(element.childNodes.filter((node) => !isCaption(node)), marks);
    const [only, ...others] = content;
    if (captions.length > 0 && only?.type === 'image' && others.length === 0) {
      const caption = plain(captions);
      if (caption) only.attrs!.caption = caption.slice(0, MAX_CAPTION);
      return content;
    }
    return [...content, ...blocks(captions, marks)];
  };

  const blocks = (nodes: Node[], marks: Mark[]): RichNode[] => {
    const out: RichNode[] = [];
    let run: RichNode[] = [];
    const flush = () => {
      const content = tidy(run);
      run = [];
      if (content.length === 0) return;
      const [only, ...others] = content;
      const href = others.length === 0 ? only!.marks?.find(({ type }) => type === 'link')?.attrs?.href : undefined;
      const documentId = typeof href === 'string' ? documents.get(href) : undefined;
      if (documentId) {
        out.push({ type: 'document', attrs: { mediaId: documentId, label: only!.text!.trim().slice(0, MAX_DOCUMENT_LABEL) || null } });
      } else out.push({ type: 'paragraph', content });
    };
    const add = (added: RichNode[]) => {
      flush();
      out.push(...added);
    };

    for (const node of nodes) {
      if (tree.isTextNode(node)) {
        const text = node.value.replace(/[ \t\r\n\f]+/g, ' ');
        if (text) run.push({ type: 'text', text, ...(marks.length > 0 && { marks }) });
        continue;
      }
      if (!tree.isElementNode(node)) continue;
      const { tagName } = node;
      if (IGNORED.has(tagName)) continue;
      if (tagName === 'br') run.push({ type: 'hardBreak' });
      else if (tagName === 'img') add(image(node, null));
      else if (tagName === 'a' && (hasClass(node, 'wp-block-button__link') || hasClass(node, 'fusion-button'))) {
        const link = resolver.link(attr(node, 'href') ?? '');
        if (link.problem) problem(link.problem);
        add([button(plain(node.childNodes), link)]);
      } else if (INLINE.has(tagName)) {
        const inner = marksIn(node, marks);
        if (isLayout(node)) {
          add(blocks(node.childNodes, inner));
          // The site's images lead nowhere: a link around one is told apart from its own enlargement.
          if (tagName === 'a' && !plain(node.childNodes)) {
            const href = attr(node, 'href') ?? '';
            if (!/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(href)) {
              const { href: target } = resolver.link(href);
              if (target) add([button('En savoir plus', { href: target })]);
            }
          }
        } else {
          run.push(...inlineOf(node.childNodes, inner));
        }
      } else if (/^h[1-6]$/.test(tagName)) {
        flush();
        for (const block of blocks(node.childNodes, [])) {
          const content = block.content?.map(({ marks: own, ...rest }) => {
            const kept = own?.filter(({ type }) => type !== 'bold') ?? [];
            return kept.length > 0 ? { ...rest, marks: kept } : rest;
          });
          out.push(block.type === 'paragraph' ? { type: 'heading', attrs: { level: tagName < 'h3' ? 2 : 3 }, content: content ?? [] } : block);
        }
      } else if (tagName === 'ul' || tagName === 'ol') add(list(node, marks));
      else if (tagName === 'li') add(blocks(node.childNodes, marks));
      else if (tagName === 'blockquote') {
        const [kept, after] = split(blocks(node.childNodes, marks));
        add([...(kept.length > 0 ? [{ type: 'blockquote', content: kept }] : []), ...after]);
      } else if (tagName === 'table') add(table(node));
      else if (tagName === 'figure') add(figure(node, marks));
      else if (tagName === 'iframe') {
        problem('embedded frame, now a link');
        const link = resolver.link(attr(node, 'src') ?? attr(node, 'data-orig-src') ?? '');
        if (link.href) add([button('Ouvrir le contenu intégré', link)]);
      } else if (FORM.has(tagName)) problem('form left out');
      else if (tagName === 'script') problem('script left out');
      else {
        if (!CONTAINERS.has(tagName)) problem(`unknown element ${/^[a-z0-9-]{1,30}$/.test(tagName) ? tagName : ''}, its text kept`);
        add(blocks(node.childNodes, marks));
        flush();
      }
    }
    flush();
    return out;
  };

  const inlineOf = (nodes: Node[], marks: Mark[]): RichNode[] =>
    nodes.flatMap((node): RichNode[] => {
      if (tree.isTextNode(node)) {
        const text = node.value.replace(/[ \t\r\n\f]+/g, ' ');
        return text ? [{ type: 'text', text, ...(marks.length > 0 && { marks }) }] : [];
      }
      if (!tree.isElementNode(node) || IGNORED.has(node.tagName)) return [];
      if (node.tagName === 'br') return [{ type: 'hardBreak' }];
      return inlineOf(node.childNodes, marksIn(node, marks));
    });

  // A document alone on its line becomes a file to download, not a link in a sentence.
  const documents = new Map<string, string>();
  for (const href of filesIn(html).links) {
    const link = resolver.link(href);
    if (link.documentId && link.href) documents.set(link.href, link.documentId);
  }

  return { content: { type: 'doc', content: blocks(parseFragment(html).childNodes, []) }, problems };
}
