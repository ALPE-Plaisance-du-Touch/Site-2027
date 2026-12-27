import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ApiError } from '../errors.js';
import { buildTestApp, resetDatabase } from '../testing/test-app.js';
import {
  checkFiles,
  imagesWithoutAltText,
  mediaIdsOf,
  replaceMediaUses,
} from './media-uses.js';
import { checkRichContent, type RichContent, type RichNode } from './rich-content.js';

const text = (value: string, marks?: RichNode['marks']): RichNode =>
  marks ? { type: 'text', text: value, marks } : { type: 'text', text: value };
const paragraph = (...content: RichNode[]): RichNode => ({ type: 'paragraph', content });
const item = (value: string): RichNode => ({ type: 'listItem', content: [paragraph(text(value))] });

/** Every block and mark of the closed list, as the editor writes them. */
const EVERYTHING: RichContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Le forum des métiers')] },
    { type: 'heading', attrs: { level: 3 }, content: [text('Programme')] },
    paragraph(
      text('Du '),
      text('gras', [{ type: 'bold' }]),
      text(', de l’'),
      text('italique', [{ type: 'italic' }, { type: 'bold' }]),
      { type: 'hardBreak' },
      text('un site', [{ type: 'link', attrs: { href: 'https://example.org/forum' } }]),
      text(', une adresse', [{ type: 'link', attrs: { href: 'mailto:contact@example.org' } }]),
      text(' et une page', [{ type: 'link', attrs: { href: '/actions/forum-des-metiers' } }]),
    ),
    { type: 'bulletList', content: [item('un'), item('deux')] },
    { type: 'orderedList', attrs: { start: 3 }, content: [item('trois')] },
    { type: 'blockquote', attrs: { author: 'Une maman' }, content: [paragraph(text('Bravo'))] },
    { type: 'image', attrs: { mediaId: 'photo', caption: 'Le stand', decorative: false } },
    { type: 'image', attrs: { mediaId: 'frise', caption: null, decorative: true } },
    {
      type: 'callout',
      attrs: { tone: 'warning', title: 'Inscription' },
      content: [paragraph(text('Avant le 15 mars'))],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [paragraph(text('Heure'))] },
            { type: 'tableHeader', content: [paragraph(text('Atelier'))] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [paragraph(text('9 h'))] },
            { type: 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [paragraph(text('Accueil'))] },
          ],
        },
      ],
    },
    {
      type: 'columns',
      content: [
        { type: 'column', content: [paragraph(text('Gauche'))] },
        { type: 'column', content: [{ type: 'button', attrs: { label: 'S’inscrire', href: '/adhesion' } }] },
      ],
    },
    { type: 'document', attrs: { mediaId: 'programme', label: 'Le programme' } },
    { type: 'audio', attrs: { mediaId: 'interview', title: 'Une interview' } },
    { type: 'paragraph' },
  ],
};

function refusal(input: unknown): string {
  try {
    checkRichContent(input);
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 400, code: 'invalid_content' });
    return (error as ApiError).message;
  }
  throw new Error('The content was accepted');
}

const withBlock = (block: unknown) => ({ type: 'doc', content: [paragraph(text('Avant')), block] });

describe('a rich content', () => {
  it('holds every block and mark of the closed list, kept unchanged', () => {
    expect(checkRichContent(structuredClone(EVERYTHING))).toEqual(EVERYTHING);
  });

  it('loses the attributes the editor writes and the site does not use', () => {
    const checked = checkRichContent(
      withBlock(
        paragraph(
          text('lien', [
            {
              type: 'link',
              attrs: { href: '/a', target: '_blank', rel: 'noopener', class: null, title: null },
            },
          ]),
        ),
      ),
    );
    expect(checked.content[1]).toEqual(paragraph(text('lien', [{ type: 'link', attrs: { href: '/a' } }])));
  });

  it('loses the width and alignment of table cells', () => {
    const cell = (type: string) => ({
      type,
      attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'center' },
      content: [paragraph(text('x'))],
    });
    const checked = checkRichContent(
      withBlock({ type: 'table', content: [{ type: 'tableRow', content: [cell('tableHeader'), cell('tableCell')] }] }),
    );
    expect(JSON.stringify(checked.content[1])).not.toMatch(/align|colwidth/);
  });

  it.each([
    ['an element outside the list', { type: 'codeBlock', content: [text('x')] }, 'content[1].type', 'not an allowed element'],
    ['a mark outside the list', paragraph(text('x', [{ type: 'strike' }])), 'content[1].content[0].marks[0].type', 'not an allowed mark'],
    ['a main title', { type: 'heading', attrs: { level: 1 }, content: [text('x')] }, 'content[1].attrs.level', 'must be one of 2, 3'],
    ['a link that runs a script', paragraph(text('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])), 'content[1].content[0].marks[0].attrs.href', 'https'],
    ['a link to an unsecured site', paragraph(text('x', [{ type: 'link', attrs: { href: 'http://example.org' } }])), 'marks[0].attrs.href', 'https'],
    ['a link to another site without its protocol', { type: 'button', attrs: { label: 'Go', href: '//evil.example' } }, 'content[1].attrs.href', 'https'],
    ['an unknown attribute', { type: 'image', attrs: { mediaId: 'a', onerror: 'alert(1)' } }, 'content[1].attrs.onerror', 'not an attribute'],
    ['an unknown key', { type: 'paragraph', html: '<b>x</b>' }, 'content[1].html', 'not allowed'],
    ['an image without its file', { type: 'image', attrs: { caption: 'x' } }, 'content[1].attrs.mediaId', 'missing'],
    ['an image inside a text', paragraph({ type: 'image', attrs: { mediaId: 'a' } }), 'content[1].content[0].type', 'not allowed here'],
    ['a single column', { type: 'columns', content: [{ type: 'column', content: [paragraph()] }] }, 'content[1].content', 'at least 2'],
    ['columns inside columns', { type: 'columns', content: [{ type: 'column', content: [{ type: 'columns', content: [] }] }, { type: 'column', content: [paragraph()] }] }, 'content[1].content[0].content[0].type', 'not allowed here'],
    ['a callout of an unknown tone', { type: 'callout', attrs: { tone: 'pink' }, content: [paragraph()] }, 'content[1].attrs.tone', 'must be one of'],
    ['an empty text', paragraph({ type: 'text', text: '' }), 'content[1].content[0].text', 'not empty'],
  ])('refuses %s, naming where', (_case, block, path, reason) => {
    const message = refusal(withBlock(block));
    expect(message).toContain(path);
    expect(message).toContain(reason);
  });

  it('refuses a document that is not one', () => {
    expect(refusal('<p>x</p>')).toContain('document');
    expect(refusal({ type: 'paragraph' })).toContain('document');
    expect(refusal({ type: 'doc', content: 'x' })).toContain('document.content');
  });

  it('refuses a depth of 50 and a text of 500 000 characters', () => {
    let nested: RichNode = paragraph(text('fond'));
    for (let level = 0; level < 25; level += 1) {
      nested = { type: 'bulletList', content: [{ type: 'listItem', content: [nested] }] };
    }
    expect(refusal({ type: 'doc', content: [nested] })).toContain('deeper than 20 levels');

    const long = { type: 'doc', content: Array.from({ length: 5 }, () => paragraph(text('a'.repeat(100_000)))) };
    const message = refusal(long);
    expect(message).toContain('document.content[2].content[0].text');
    expect(message).toContain('more than 200000 characters');
  });
});

describe('the files of a rich content', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(app.db);
    const file = (id: string, kind: 'IMAGE' | 'DOCUMENT' | 'AUDIO', altText: string | null = null) => ({
      id,
      kind,
      altText,
      fileName: `${id}.bin`,
      contentType: kind === 'IMAGE' ? 'image/png' : 'application/pdf',
      size: 1,
      data: new Uint8Array([1]),
    });
    await app.db.media.createMany({
      data: [
        file('photo', 'IMAGE', 'Un stand de la bourse'),
        file('frise', 'IMAGE'),
        file('programme', 'DOCUMENT'),
        file('interview', 'AUDIO'),
        file('affiche', 'IMAGE'),
      ],
    });
  });

  const twice: RichContent = {
    type: 'doc',
    content: [
      ...EVERYTHING.content,
      { type: 'columns', content: [
        { type: 'column', content: [{ type: 'image', attrs: { mediaId: 'affiche' } }] },
        { type: 'column', content: [{ type: 'image', attrs: { mediaId: 'photo' } }] },
      ] },
    ],
  };

  it('are listed once each, in their order', () => {
    expect(mediaIdsOf(twice)).toEqual(['photo', 'frise', 'programme', 'interview', 'affiche']);
  });

  it('must exist, and be an image where an image is shown', async () => {
    await expect(checkFiles(app.db, twice)).resolves.toBeUndefined();

    const missing = withBlock({ type: 'image', attrs: { mediaId: 'disparue' } }) as RichContent;
    await expect(checkFiles(app.db, missing)).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('document.content[1].attrs.mediaId: this file is not in the media library'),
    });
    const pdf = withBlock({ type: 'image', attrs: { mediaId: 'programme' } }) as RichContent;
    await expect(checkFiles(app.db, pdf)).rejects.toMatchObject({
      message: expect.stringContaining('is a document, not an image'),
    });
    const photo = withBlock({ type: 'document', attrs: { mediaId: 'photo' } }) as RichContent;
    await expect(checkFiles(app.db, photo)).rejects.toMatchObject({
      message: expect.stringContaining('is an image, not a document'),
    });
    const silent = withBlock({ type: 'audio', attrs: { mediaId: 'programme' } }) as RichContent;
    await expect(checkFiles(app.db, silent)).rejects.toMatchObject({
      message: expect.stringContaining('is a document, not a recording'),
    });
  });

  it('name the images shown without alt text, decorative ones aside', async () => {
    // « frise » is decorative here, « affiche » is not.
    expect(await imagesWithoutAltText(app.db, [EVERYTHING])).toEqual([]);
    expect(await imagesWithoutAltText(app.db, [twice])).toEqual(['affiche']);
  });

  it('are recorded for their content, replaced at each save, and kept from deletion', async () => {
    await app.db.$transaction((tx) => replaceMediaUses(tx, 'PAGE', 'accueil', mediaIdsOf(twice)));
    await app.db.$transaction((tx) => replaceMediaUses(tx, 'PAGE', 'accueil', ['photo', 'photo']));

    const uses = await app.db.mediaUse.findMany({ where: { contentId: 'accueil' } });
    expect(uses.map(({ mediaId }) => mediaId)).toEqual(['photo']);
    await expect(app.db.media.delete({ where: { id: 'photo' } })).rejects.toThrow();
    await app.db.media.delete({ where: { id: 'affiche' } });
  });
});
