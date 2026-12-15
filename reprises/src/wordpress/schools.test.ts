import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCHOOL_PAGE } from './fixtures/wordpress.ts';
import { schoolDetails } from './read.ts';
import { fieldsOf } from './schools.ts';

test('reads the details under their headings, and nothing outside that section', () => {
  assert.deepEqual(fieldsOf(schoolDetails(SCHOOL_PAGE)), {
    fields: {
      headName: 'Camille Exemple',
      postalAddress: '1 rue Inventée, 31830 Plaisance du Touch',
      hours: '8h30 - 11h30',
      phone: '05 00 00 00 00',
      email: 'ecole@example.org',
      website: 'https://ecole.example.org/',
    },
    problems: [],
  });
});

test('leaves out a value that is not where it belongs, without quoting it', () => {
  const { fields, problems } = fieldsOf({
    Direction: { text: '05 00 00 00 00', hrefs: [] },
    Téléphone: { text: 'sur demande', hrefs: [] },
    Mail: { text: 'à venir', hrefs: [] },
    'Site web': { text: 'lien', hrefs: ['javascript:alert(1)'] },
  });
  assert.deepEqual(fields, {});
  assert.deepEqual(problems, ['head left out: it holds a number', 'phone left out: unreadable', 'e-mail address left out: unreadable']);
});
