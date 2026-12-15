import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadOf } from './news.ts';

const html = (rendered: string) => ({ rendered });

test('keeps a summary someone wrote, not one made from the text', () => {
  const content = html('<p>La fête a lieu samedi dans la cour.</p>');
  assert.equal(leadOf({ excerpt: html('<p>Tout savoir sur la f&ecirc;te.</p>'), content }), 'Tout savoir sur la fête.');
  assert.equal(leadOf({ excerpt: html('<p>La fête a lieu samedi</p>'), content }), null);
  assert.equal(leadOf({ excerpt: html('<p>Autre début [&hellip;]</p>'), content }), null);
  assert.equal(leadOf({ excerpt: html(''), content }), null);
});
