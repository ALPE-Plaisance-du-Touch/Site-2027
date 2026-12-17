import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Journal } from '../journal.ts';
import { Report } from '../report.ts';
import { rehearsal } from './fixtures/nocodb.ts';
import { importNocoDb } from './run.ts';

test('a second run writes nothing', async () => {
  const run = rehearsal();
  await importNocoDb(run);
  assert.ok(run.site.writes.length > 0);
  run.site.writes.length = 0;
  const report = new Report();
  await importNocoDb({ ...run, report });
  assert.deepEqual(run.site.writes, []);
  assert.doesNotMatch(report.render(), /(?:created|updated|refused) [1-9]/);
});

test('a run prints counts and source ids, never what it read', async () => {
  const run = rehearsal();
  await importNocoDb(run);
  const printed = run.report.render();
  for (const row of [...run.source.people, ...run.source.families, ...run.source.candidates]) {
    for (const column of ['Prénom', 'Nom', 'Nom du foyer', 'Email', 'Téléphone', 'Métier', 'Notes']) {
      const value = row.fields[column];
      if (typeof value === 'string') assert.ok(!printed.includes(value), `${column} of row ${row.id} is printed`);
    }
  }
});

test('a run stops on the journal of another database, before writing', async () => {
  const run = rehearsal();
  const journal = new Journal(null);
  journal.set('schools', 1, 'a-school-since-dropped');
  await assert.rejects(importNocoDb({ ...run, journal }), /of another database/);
  assert.deepEqual(run.site.writes, []);
});
