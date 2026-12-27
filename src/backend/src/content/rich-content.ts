import { ApiError } from '../errors.js';

/**
 * The closed list of what a rich content may hold: Tiptap JSON, checked node by node. Anything
 * else is refused, naming the path of the first fault, so that no markup ever reaches a page.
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

/** Deep enough for lists nested five times inside columns, far from what a page needs. */
export const MAX_DEPTH = 20;
/** About sixty printed pages. */
export const MAX_TEXT_LENGTH = 200_000;
export const MAX_NODES = 20_000;
const MAX_HREF_LENGTH = 2000;

export const CALLOUT_TONES = ['info', 'success', 'warning', 'danger'] as const;

type Check = (value: unknown) => string | null;

interface AttrRule {
  check: Check;
  required?: boolean;
}

interface NodeRule {
  attrs?: Record<string, AttrRule>;
  /** Attributes the editor always writes and the site does not use: accepted, then left out. */
  ignored?: readonly string[];
  /** Child types allowed; absent means the node holds nothing. */
  content?: readonly string[];
  min?: number;
  max?: number;
}

const text =
  (maxLength: number): Check =>
  (value) =>
    typeof value !== 'string' || value.trim() === ''
      ? 'must be a text that is not blank'
      : value.length > maxLength
        ? `must be ${maxLength} characters at most`
        : null;

const optional =
  (check: Check): Check =>
  (value) =>
    value === null || value === undefined ? null : check(value);

const oneOf =
  (values: readonly unknown[]): Check =>
  (value) =>
    values.includes(value) ? null : `must be one of ${values.map(String).join(', ')}`;

const integer =
  (min: number, max: number): Check =>
  (value) =>
    Number.isInteger(value) && (value as number) >= min && (value as number) <= max
      ? null
      : `must be a whole number from ${min} to ${max}`;

const MEDIA_ID = /^[A-Za-z0-9_-]{1,64}$/;
const mediaId: Check = (value) =>
  typeof value === 'string' && MEDIA_ID.test(value) ? null : 'must be a file identifier';

/** A link leads to a secure site, an e-mail address or a page of this site: nothing that runs. */
export function isAllowedHref(value: unknown): boolean {
  if (typeof value !== 'string' || value.length > MAX_HREF_LENGTH) return false;
  if (value.startsWith('/')) return /^\/(?!\/)[^\s\\]*$/.test(value);
  if (/^mailto:[^\s@]+@[^\s@]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== '' && !/\s/.test(value);
  } catch {
    return false;
  }
}

const href: Check = (value) =>
  isAllowedHref(value) ? null : 'must be an https address, a mailto address or a path of the site';

const INLINE = ['text', 'hardBreak'] as const;
const TEXT_BLOCKS = ['paragraph', 'bulletList', 'orderedList'] as const;
const FLOW = [
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'blockquote',
  'image',
  'callout',
  'table',
  'button',
  'document',
  'audio',
] as const;

const NODES: Record<string, NodeRule> = {
  doc: { content: [...FLOW, 'columns'] },
  paragraph: { content: INLINE },
  heading: {
    attrs: { level: { check: oneOf([2, 3]), required: true } },
    content: INLINE,
  },
  hardBreak: {},
  bulletList: { content: ['listItem'], min: 1 },
  orderedList: {
    attrs: { start: { check: optional(integer(1, 10_000)) } },
    ignored: ['type'],
    content: ['listItem'],
    min: 1,
  },
  listItem: { content: TEXT_BLOCKS, min: 1 },
  blockquote: {
    attrs: { author: { check: optional(text(200)) } },
    content: TEXT_BLOCKS,
    min: 1,
  },
  image: {
    attrs: {
      mediaId: { check: mediaId, required: true },
      caption: { check: optional(text(500)) },
      // A decorative image gets an empty alternative, and needs no alt text to be published.
      decorative: { check: optional(oneOf([true, false])) },
    },
  },
  callout: {
    attrs: {
      tone: { check: oneOf(CALLOUT_TONES), required: true },
      title: { check: optional(text(200)) },
    },
    content: TEXT_BLOCKS,
    min: 1,
  },
  table: { content: ['tableRow'], min: 1, max: 200 },
  tableRow: { content: ['tableHeader', 'tableCell'], min: 1, max: 20 },
  tableHeader: {
    attrs: { colspan: { check: optional(integer(1, 20)) }, rowspan: { check: optional(integer(1, 200)) } },
    ignored: ['colwidth', 'align'],
    content: TEXT_BLOCKS,
    min: 1,
  },
  tableCell: {
    attrs: { colspan: { check: optional(integer(1, 20)) }, rowspan: { check: optional(integer(1, 200)) } },
    ignored: ['colwidth', 'align'],
    content: TEXT_BLOCKS,
    min: 1,
  },
  columns: { content: ['column'], min: 2, max: 3 },
  column: { content: FLOW, min: 1 },
  button: {
    attrs: { label: { check: text(100), required: true }, href: { check: href, required: true } },
  },
  document: {
    attrs: { mediaId: { check: mediaId, required: true }, label: { check: optional(text(200)) } },
  },
  audio: {
    attrs: { mediaId: { check: mediaId, required: true }, title: { check: optional(text(200)) } },
  },
};

const MARKS: Record<string, NodeRule> = {
  bold: {},
  italic: {},
  link: {
    attrs: { href: { check: href, required: true } },
    ignored: ['target', 'rel', 'class', 'title'],
  },
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

class Fault extends Error {
  constructor(
    readonly path: string,
    reason: string,
  ) {
    super(reason);
  }
}

function checkAttrs(
  path: string,
  rule: NodeRule,
  attrs: unknown,
): Record<string, unknown> | undefined {
  if (attrs !== undefined && !isObject(attrs)) throw new Fault(`${path}.attrs`, 'must be an object');
  const given = attrs ?? {};
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(given)) {
    if (rule.ignored?.includes(name)) continue;
    const attrRule = rule.attrs?.[name];
    if (!attrRule) throw new Fault(`${path}.attrs.${name}`, 'is not an attribute of this element');
    const fault = attrRule.check(value);
    if (fault) throw new Fault(`${path}.attrs.${name}`, fault);
    kept[name] = value;
  }
  for (const [name, attrRule] of Object.entries(rule.attrs ?? {})) {
    if (attrRule.required && !(name in kept)) throw new Fault(`${path}.attrs.${name}`, 'is missing');
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

const KNOWN_KEYS = new Set(['type', 'attrs', 'content', 'marks', 'text']);

/** Checks a document against the closed list and returns it without the ignored attributes. */
export function checkRichContent(input: unknown): RichContent {
  let nodes = 0;
  let textLength = 0;

  const checkMarks = (path: string, marks: unknown): RichMark[] | undefined => {
    if (marks === undefined) return undefined;
    if (!Array.isArray(marks)) throw new Fault(path, 'must be a list');
    const seen = new Set<string>();
    const kept = marks.map((mark: unknown, index) => {
      const markPath = `${path}[${index}]`;
      if (!isObject(mark) || typeof mark.type !== 'string') {
        throw new Fault(markPath, 'must be a mark with a type');
      }
      const rule = MARKS[mark.type];
      if (!rule || !Object.hasOwn(MARKS, mark.type)) {
        throw new Fault(`${markPath}.type`, `"${mark.type}" is not an allowed mark`);
      }
      if (seen.has(mark.type)) throw new Fault(markPath, 'is given twice');
      seen.add(mark.type);
      for (const key of Object.keys(mark)) {
        if (key !== 'type' && key !== 'attrs') throw new Fault(`${markPath}.${key}`, 'is not allowed');
      }
      const attrs = checkAttrs(markPath, rule, mark.attrs);
      return attrs ? { type: mark.type, attrs } : { type: mark.type };
    });
    return kept.length > 0 ? kept : undefined;
  };

  const checkNode = (path: string, node: unknown, allowed: readonly string[], depth: number): RichNode => {
    if (depth > MAX_DEPTH) throw new Fault(path, `is nested deeper than ${MAX_DEPTH} levels`);
    nodes += 1;
    if (nodes > MAX_NODES) throw new Fault(path, `the content holds more than ${MAX_NODES} elements`);
    if (!isObject(node) || typeof node.type !== 'string') {
      throw new Fault(path, 'must be an element with a type');
    }
    for (const key of Object.keys(node)) {
      if (!KNOWN_KEYS.has(key)) throw new Fault(`${path}.${key}`, 'is not allowed');
    }
    const { type } = node;
    if (!allowed.includes(type)) {
      const known = type === 'text' || Object.hasOwn(NODES, type);
      throw new Fault(
        `${path}.type`,
        known ? `"${type}" is not allowed here` : `"${type}" is not an allowed element`,
      );
    }

    if (type === 'text') {
      if (typeof node.text !== 'string' || node.text === '') {
        throw new Fault(`${path}.text`, 'must be a text that is not empty');
      }
      textLength += node.text.length;
      if (textLength > MAX_TEXT_LENGTH) {
        throw new Fault(`${path}.text`, `the content holds more than ${MAX_TEXT_LENGTH} characters`);
      }
      if (node.attrs !== undefined || node.content !== undefined) {
        throw new Fault(path, 'a text holds no attribute and no element');
      }
      const marks = checkMarks(`${path}.marks`, node.marks);
      return marks ? { type, text: node.text, marks } : { type, text: node.text };
    }

    const rule = NODES[type] as NodeRule;
    if (node.text !== undefined) throw new Fault(`${path}.text`, 'is not allowed');
    if (node.marks !== undefined) throw new Fault(`${path}.marks`, 'is not allowed');
    const attrs = checkAttrs(path, rule, node.attrs);
    const result: RichNode = attrs ? { type, attrs } : { type };

    if (!rule.content) {
      if (node.content !== undefined) throw new Fault(`${path}.content`, 'holds nothing');
      return result;
    }
    const children = node.content ?? [];
    if (!Array.isArray(children)) throw new Fault(`${path}.content`, 'must be a list');
    if (children.length < (rule.min ?? 0)) {
      throw new Fault(`${path}.content`, `must hold at least ${rule.min} element(s)`);
    }
    if (rule.max !== undefined && children.length > rule.max) {
      throw new Fault(`${path}.content`, `must hold at most ${rule.max} elements`);
    }
    const content = children.map((child: unknown, index) =>
      checkNode(`${path}.content[${index}]`, child, rule.content as readonly string[], depth + 1),
    );
    if (node.content !== undefined) result.content = content;
    return result;
  };

  try {
    if (!isObject(input) || input.type !== 'doc') {
      throw new Fault('document', 'must be a document of type "doc"');
    }
    const doc = checkNode('document', input, ['doc'], 0);
    return { type: 'doc', content: doc.content ?? [] };
  } catch (error) {
    if (error instanceof Fault) {
      throw new ApiError(400, 'invalid_content', `Content refused at ${error.path}: ${error.message}`);
    }
    throw error;
  }
}

/** Visits every node, with its path, depth first. */
export function* walk(
  content: RichContent,
): Generator<{ node: RichNode; path: string }, void, undefined> {
  function* visit(nodes: RichNode[], path: string): Generator<{ node: RichNode; path: string }> {
    for (const [index, node] of nodes.entries()) {
      const nodePath = `${path}.content[${index}]`;
      yield { node, path: nodePath };
      if (node.content) yield* visit(node.content, nodePath);
    }
  }
  yield* visit(content.content, 'document');
}
