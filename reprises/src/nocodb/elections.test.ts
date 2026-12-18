import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { importCandidates, importLists } from './elections.ts';
import { importPeople } from './families.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importSchools, importYears } from './years.ts';

async function ready() {
  const run = rehearsal();
  await importYears(run);
  await importSchools(run);
  await importPeople(run);
  run.site.writes.length = 0;
  return run;
}

describe('the lists', () => {
  test('arrive with the results NocoDB knows; two of one school and year become one', async () => {
    const run = await ready();
    await importLists(run);
    assert.deepEqual(sent(run, /POST/), [
      { schoolId: 'alphonse-daudet', firstYear: 2026 },
      { schoolId: 'la-riviere', firstYear: 2025 },
      { schoolId: 'alphonse-daudet', firstYear: 2022 },
    ]);
    assert.deepEqual(sent(run, /PATCH/), [
      { registered: 200, voters: 90, blankOrInvalid: 0, seats: 8, seatsAlpe: 8 },
      { turnoutPercent: 41.5 },
    ]);
    assert.equal(run.journal.get('lists', 3), run.journal.get('lists', 2));
    assert.deepEqual(run.report.listed('lists'), [
      { sourceId: '4', reason: 'its school is not on the site' },
      { sourceId: '3', reason: 'second list of its school and year: its candidates join the first, its results are left out' },
    ]);
  });

  test('a list already on the site receives the results, and is not made again', async () => {
    const run = await ready();
    const { id } = await run.site.post<{ id: string }>('/api/elections', { schoolId: 'alphonse-daudet', firstYear: 2026 });
    run.site.writes.length = 0;
    await importLists(run);
    assert.equal(run.site.writes[0]!.call, `PATCH /api/elections/${id}`);
    assert.equal(run.report.counts('lists').updated, 1);
  });
});

test('candidates keep their role, result and person; one without a person goes after a year', async () => {
  const run = await ready();
  await importLists(run);
  run.site.writes.length = 0;
  await importCandidates(run);
  assert.deepEqual(sent(run, /candidates$/), [
    {
      firstName: 'Camille',
      lastName: 'Martin',
      role: 'HEAD_OF_LIST',
      result: 'TITULAR',
      guardianId: run.journal.get('people', 1),
      notes: null,
    },
    { firstName: 'Dominique', lastName: 'Blanc', role: 'CANDIDATE', result: 'SUBSTITUTE', guardianId: null, notes: null },
    { firstName: 'Claude', lastName: 'Noir', role: 'CANDIDATE', result: null, guardianId: null, notes: null },
  ]);
  assert.deepEqual(run.report.leftOut('candidates'), { 'past retention': 1, 'its list is not imported': 1 });
});
