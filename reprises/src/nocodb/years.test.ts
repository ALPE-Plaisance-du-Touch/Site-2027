import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SCHOOLS } from '../wordpress/tables.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importSchools, importYears, matchSchool } from './years.ts';

const schools = SCHOOLS.map((school) => ({ ...school, helloAssoLabel: null }));

describe('school years', () => {
  test('arrive with their fee in cents and their HelloAsso form', async () => {
    const run = rehearsal();
    await importYears(run);
    assert.deepEqual(sent(run, /^POST/), [
      { firstYear: 2026, feeCents: 1200, helloAssoFormSlug: 'adhesion-2026-2027' },
      { firstYear: 2025, feeCents: 1050 },
      { firstYear: 2022 },
    ]);
    assert.deepEqual(run.report.listed('years'), [{ sourceId: '3', reason: 'HelloAsso form left out: unreadable' }]);
  });

  test('complete the years already on the site, and leave those that are the same', async () => {
    const run = rehearsal();
    await run.site.post('/api/school-years', { firstYear: 2026, feeCents: 1000, helloAssoFormSlug: null });
    await run.site.post('/api/school-years', { firstYear: 2025, feeCents: 1050, helloAssoFormSlug: null });
    run.site.writes.length = 0;
    await importYears(run);
    assert.deepEqual(run.site.writes.map(({ call }) => call), ['PATCH /api/school-years/dry-1', 'POST /api/school-years']);
    assert.deepEqual(run.report.counts('years'), { read: 3, created: 1, updated: 1, skipped: 1, refused: 0 });
  });
});

describe('schools', () => {
  test('are found by the words that tell them apart', () => {
    for (const [name, slug] of [
      ['École maternelle le Blé en Herbe', 'le-ble-en-herbe'],
      ['Maternelle 3 Pommes', 'trois-pommes'],
      ['Élémentaire La Rivière', 'la-riviere'],
      ['Lycée Françoise', 'dissard-francoise'],
      ['COLLEGE GALILEE', 'galilee'],
      ['Collège des Nuages', undefined],
      ['École maternelle', undefined],
    ] as const) {
      assert.equal(matchSchool(name, schools)?.slug, slug, name);
    }
  });

  test('two candidates are no answer, unless one holds the HelloAsso label', () => {
    const twins = [
      { shortName: 'Jean Moulin', fullName: 'École Jean Moulin', helloAssoLabel: null },
      { shortName: 'Jean Moulin', fullName: 'Collège Jean Moulin', helloAssoLabel: 'Collège Jean Moulin' },
    ];
    assert.equal(matchSchool('Jean Moulin', twins), null);
    assert.equal(matchSchool('Collège Jean Moulin', twins), twins[1]);
  });

  test('receive their HelloAsso label and the school they are attached to; none is created', async () => {
    const run = rehearsal();
    await importSchools(run);
    assert.deepEqual(run.site.writes, [
      { call: 'PATCH /api/schools/alphonse-daudet', body: { helloAssoLabel: 'École élémentaire Alphonse Daudet' } },
      { call: 'PATCH /api/schools/la-riviere', body: { helloAssoLabel: 'Maternelle La Rivière' } },
      { call: 'PATCH /api/schools/jules-verne', body: { helloAssoLabel: 'Collège Jules Verne' } },
      // The nursery of La Rivière is the same school on the site: not attached to itself.
      { call: 'PATCH /api/schools/la-riviere', body: { attachedToId: 'jules-verne' } },
    ]);
    assert.deepEqual(run.report.listed('schools'), [
      { sourceId: '5', reason: 'not on the site: its children keep its name, typed in full' },
      { sourceId: '3', reason: 'its school already has another HelloAsso label, kept' },
    ]);
  });
});
