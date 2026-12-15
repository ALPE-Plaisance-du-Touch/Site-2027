import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { convert, filesIn, type Resolver } from './content.ts';
import { BLOCK_POST, CLASSIC_POST, TABLE_PAGE, UPLOADS } from './fixtures/wordpress.ts';

const resolver: Resolver = {
  image: (url) => (url.includes('/perdue') ? null : 'media-1'),
  link: (href) => {
    if (href.endsWith('.pdf')) return { href: '/api/media/media-2/file', documentId: 'media-2' };
    if (href.startsWith('#')) return { href: null, problem: 'link within the page, its text kept' };
    return { href };
  },
};
const blocksOf = (html: string) => convert(html, resolver).content.content;
const text = (value: string, ...marks: string[]) => ({ type: 'text', text: value, ...(marks.length > 0 && { marks: marks.map((type) => ({ type })) }) });

describe('converting a body', () => {
  test('keeps the text, its marks and line breaks, and shows lazy images once', () => {
    assert.deepEqual(blocksOf(CLASSIC_POST), [
      {
        type: 'paragraph',
        content: [text('Une '), text('belle', 'bold'), text('\u00a0fête.'), { type: 'hardBreak' }, text('Merci à tous.')],
      },
      { type: 'image', attrs: { mediaId: 'media-1', caption: null, decorative: false } },
      { type: 'image', attrs: { mediaId: 'media-1', caption: 'Le stand', decorative: false } },
    ]);
  });

  test('turns blocks into those of the site, and reports what has no equivalent', () => {
    const { content, problems } = convert(BLOCK_POST, resolver);
    const [heading, list, document, links, button, frame, unknown] = content.content;
    assert.deepEqual(heading, { type: 'heading', attrs: { level: 2 }, content: [text('Programme')] });
    assert.equal(list?.type, 'bulletList');
    assert.deepEqual(list?.content?.[0], {
      type: 'listItem',
      content: [
        { type: 'paragraph', content: [text('Matin')] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('Accueil')] }] }] },
      ],
    });
    assert.deepEqual(document, { type: 'document', attrs: { mediaId: 'media-2', label: 'Le tract' } });
    assert.equal(links?.content?.map((node) => node.text).join(''), 'Voir ce site, plus bas et ceci.');
    assert.deepEqual(button, { type: 'button', attrs: { label: 'Nous écrire', href: 'https://alpe-plaisance.org/lassociation/contact/' } });
    assert.deepEqual(frame, { type: 'button', attrs: { label: 'Ouvrir le contenu intégré', href: 'https://docs.example.org/formulaire' } });
    assert.deepEqual(unknown, { type: 'paragraph', content: [text('Défilant')] });
    assert.deepEqual([...problems.keys()].sort(), [
      'embedded frame, now a link',
      'form left out',
      'link within the page, its text kept',
      'script left out',
      'unknown element marquee, its text kept',
    ]);
  });

  test('keeps tables and quotes', () => {
    assert.deepEqual(blocksOf(TABLE_PAGE), [
      { type: 'heading', attrs: { level: 3 }, content: [text('Horaires')] },
      {
        type: 'table',
        content: [
          { type: 'tableRow', content: [{ type: 'tableHeader', attrs: { colspan: 2 }, content: [{ type: 'paragraph', content: [text('Jour')] }] }] },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [{ type: 'paragraph', content: [text('Lundi')] }] },
              { type: 'tableCell', content: [{ type: 'paragraph' }] },
            ],
          },
        ],
      },
      { type: 'blockquote', content: [{ type: 'paragraph', content: [text('Bienvenue')] }] },
    ]);
  });

  test('takes an image out of a list, and reports one the library lacks', () => {
    const { content, problems } = convert(`<ul><li>Avant<img src="${UPLOADS}/a.jpg"></li></ul><p>Texte <img src="${UPLOADS}/perdue.jpg"> suite</p>`, resolver);
    assert.deepEqual(content.content.map(({ type }) => type), ['bulletList', 'image', 'paragraph', 'paragraph']);
    assert.equal(problems.get('image not in the library'), 1);
  });

  test('an empty body gives an empty document', () => {
    assert.deepEqual(blocksOf('<p>&nbsp;</p><div><br></div>\n'), []);
  });

  test('lists the files of a body, behind lazy loading', () => {
    assert.deepEqual(filesIn(CLASSIC_POST).images, [
      { url: `${UPLOADS}/cour-300x200.jpg`, alt: '' },
      { url: `${UPLOADS}/stand.png`, alt: 'Un stand de jeux' },
    ]);
  });
});
