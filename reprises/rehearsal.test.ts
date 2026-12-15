import assert from 'node:assert/strict';
import { test } from 'node:test';
import { droppable, rehearsalUrl, REHEARSAL_DATABASE } from './rehearsal.ts';

test('only the rehearsal database can be dropped', () => {
  assert.equal(droppable(REHEARSAL_DATABASE), 'alpe_reprise');
  for (const name of ['alpe', 'alpe_test', 'alpe_e2e', 'postgres', 'alpe_reprise; DROP DATABASE alpe']) {
    assert.throws(() => droppable(name), /only alpe_reprise/);
  }
});

test('the rehearsal database sits beside the local one', () => {
  assert.equal(rehearsalUrl('5433'), 'postgresql://alpe:alpe@127.0.0.1:5433/alpe_reprise');
});
