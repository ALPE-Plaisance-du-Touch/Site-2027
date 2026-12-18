import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importDuplicates } from './duplicates.ts';
import { importPeople } from './families.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importYears } from './years.ts';

test('only the people judged different are recorded; the rest is left to the detection', async () => {
  const run = rehearsal();
  await importYears(run);
  await importPeople(run);
  await importDuplicates(run);
  const guardianIds = [run.journal.get('people', 1), run.journal.get('people', 3)];
  assert.deepEqual(sent(run, /dismissed$/), [{ guardianIds }]);
  assert.deepEqual(run.report.leftOut('duplicates'), {
    'fewer than two of its records are imported': 1,
    'not decided as different people: left to the detection': 2,
  });
});
