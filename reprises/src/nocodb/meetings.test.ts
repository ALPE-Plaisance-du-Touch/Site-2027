import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importPeople } from './families.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importMeetings } from './meetings.ts';
import { importYears } from './years.ts';

test('meetings become internal events, with those present among the people kept', async () => {
  const run = rehearsal();
  await importYears(run);
  await importPeople(run);
  run.site.writes.length = 0;
  await importMeetings(run);
  const internal = { allDay: true, visibility: 'INTERNAL' };
  assert.deepEqual(sent(run, /events$/), [
    { title: 'AG de rentrée', slug: 'interne-2026-09-24-1', startsAt: '2026-09-24', type: 'GENERAL_MEETING', ...internal },
    { title: 'Réunion', slug: 'interne-2027-02-03-2', startsAt: '2027-02-03', type: 'MEETING', ...internal },
  ]);
  // A meeting to come is published now, not scheduled.
  assert.deepEqual(sent(run, /publish$/), [
    { publishedAt: '2026-09-24T00:00:00.000Z' },
    { publishedAt: '2026-12-17T09:00:00.000Z' },
  ]);
  const present = [run.journal.get('people', 1), run.journal.get('people', 2)];
  assert.deepEqual(sent(run, /attendance/), [{ present, absent: [] }]);
  assert.deepEqual(run.report.listed('meetings'), [{ sourceId: '3', reason: 'no date: left out' }]);
  assert.deepEqual(run.report.listed('attendance'), [{ sourceId: '1', reason: '1 of those present are not imported' }]);
});
