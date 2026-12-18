import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importPeople } from './families.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importMandates } from './mandates.ts';
import { importSchools, importYears } from './years.ts';

test('mandates arrive with their function, without any consent; the others are told apart', async () => {
  const run = rehearsal();
  await importYears(run);
  await importSchools(run);
  await importPeople(run);
  await importMandates(run);
  assert.deepEqual(sent(run, /mandates$/), [
    // Its school is left out: the site takes one for a vice-presidency only.
    {
      schoolYearId: run.journal.get('years', 1),
      guardianId: run.journal.get('people', 1),
      function: 'PRESIDENT',
      body: 'BUREAU',
      functionEmail: 'presidence@example.org',
      displayConsent: false,
      notes: null,
    },
    {
      schoolYearId: run.journal.get('years', 2),
      guardianId: run.journal.get('people', 6),
      function: 'VICE_PRESIDENT_MIDDLE',
      body: 'BOARD',
      schoolId: 'jules-verne',
      functionEmail: null,
      displayConsent: false,
      notes: null,
    },
  ]);
  assert.deepEqual(run.report.listed('mandates'), [
    { sourceId: '4', reason: 'head of list, but of no list of that year' },
    { sourceId: '5', reason: 'function without equivalent: for the contacts of an action' },
    { sourceId: '2', reason: 'no body: taken as BOARD' },
  ]);
  assert.deepEqual(run.report.leftOut('mandates'), {
    'head of list: read from the lists': 1,
    'head of list, but of no list of that year': 1,
    'function without equivalent: for the contacts of an action': 1,
    'its person is not imported': 1,
  });
});
