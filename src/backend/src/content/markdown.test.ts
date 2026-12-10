import { describe, expect, it } from 'vitest';
import { markdownToRichContent } from './markdown.js';

const text = (value: string) => ({ type: 'text', text: value });
const paragraph = (...content: object[]) => ({ type: 'paragraph', content });
const item = (value: string) => ({ type: 'listItem', content: [paragraph(text(value))] });

describe('Markdown', () => {
  it('becomes the same JSON as the editor writes', () => {
    const markdown = [
      '## La bourse aux vêtements',
      '',
      'Du **gras**, de l’*italique* et un [lien](https://example.org "Titre").',
      '',
      '- un',
      '- deux',
      '',
      '3. trois',
      '',
      '> Une citation',
      '',
      '### Horaires',
      '',
      '| Jour | Heure |',
      '|---|---|',
      '| Samedi | 9 h |',
      '',
      '![Des portants](/api/media/photo-1/960 "La salle")',
      '',
      '[Le programme](/api/media/programme/file)',
    ].join('\n');

    expect(markdownToRichContent(markdown)).toEqual({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [text('La bourse aux vêtements')] },
        paragraph(
          text('Du '),
          { type: 'text', text: 'gras', marks: [{ type: 'bold' }] },
          text(', de l’'),
          { type: 'text', text: 'italique', marks: [{ type: 'italic' }] },
          text(' et un '),
          { type: 'text', text: 'lien', marks: [{ type: 'link', attrs: { href: 'https://example.org' } }] },
          text('.'),
        ),
        { type: 'bulletList', content: [item('un'), item('deux')] },
        { type: 'orderedList', attrs: { start: 3 }, content: [item('trois')] },
        { type: 'blockquote', content: [paragraph(text('Une citation'))] },
        { type: 'heading', attrs: { level: 3 }, content: [text('Horaires')] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [paragraph(text('Jour'))] },
                { type: 'tableHeader', content: [paragraph(text('Heure'))] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [paragraph(text('Samedi'))] },
                { type: 'tableCell', content: [paragraph(text('9 h'))] },
              ],
            },
          ],
        },
        { type: 'image', attrs: { mediaId: 'photo-1', caption: 'La salle', decorative: false } },
        { type: 'document', attrs: { mediaId: 'programme', label: 'Le programme' } },
      ],
    });
  });

  it('keeps embedded HTML as plain text, never as markup', () => {
    const content = markdownToRichContent(
      '<script>alert(1)</script>\n\nUn <b onclick="x">mot</b>\n\n<img src=x onerror=alert(1)>',
    );
    expect(content.content).toEqual([
      paragraph(text('<script>alert(1)</script>')),
      paragraph(text('Un <b onclick="x">mot</b>')),
      paragraph(text('<img src=x onerror=alert(1)>')),
    ]);
  });

  it('keeps the text of what the site does not show, without its form', () => {
    const content = markdownToRichContent('`code` et ~~barré~~\n\n---\n\n```\nune\nautre\n```');
    expect(content.content).toEqual([
      paragraph(text('code'), text(' et '), text('barré')),
      paragraph(text('une'), { type: 'hardBreak' }, text('autre')),
    ]);
  });

  it('takes an image out of its sentence', () => {
    expect(markdownToRichContent('Avant ![x](/api/media/a/file) après').content).toEqual([
      paragraph(text('Avant ')),
      { type: 'image', attrs: { mediaId: 'a', caption: null, decorative: false } },
      paragraph(text(' après')),
    ]);
  });

  it.each([
    ['a main title', '# Titre', 'document.content[0].attrs.level'],
    ['a link that runs a script', '[x](javascript:alert(1))', 'marks[0].attrs.href'],
    ['an image from another site', '![x](https://example.org/a.png)', 'must come from the media library'],
  ])('refuses %s', (_case, markdown, reason) => {
    expect(() => markdownToRichContent(markdown)).toThrow(reason);
  });

  it('refuses a text far too long before reading it', () => {
    expect(() => markdownToRichContent('a'.repeat(500_000))).toThrow('more than 200000 characters');
  });
});
