import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importChannels } from './channels.ts';
import { importPeople } from './families.ts';
import { rehearsal, sent } from './fixtures/nocodb.ts';
import { importSchools, importYears } from './years.ts';

async function imported() {
  const run = rehearsal();
  await importYears(run);
  await importSchools(run);
  await importPeople(run);
  run.site.writes.length = 0;
  await importChannels(run);
  return run;
}
const items = (bodies: Record<string, unknown>[]) => bodies.flatMap((body) => body.items as Record<string, unknown>[]);

test('communities are all followed until their channels are set, then as in NocoDB', async () => {
  const run = await imported();
  assert.deepEqual(items(sent(run, /communities$/)), [
    { jid: '120363000000000001@g.us', name: 'ALPE', isActive: true, notes: null },
    { jid: '120363000000000002@g.us', name: 'Jules Verne', isActive: true, notes: null, schoolId: 'jules-verne' },
    { jid: '120363000000000002@g.us', name: 'Jules Verne', isActive: false },
  ]);
  assert.match(run.site.writes.at(-1)!.call, /communities$/);
  assert.deepEqual(
    items(sent(run, /sync$/)).map(({ jid, communityJid }) => [jid, communityJid]),
    [
      ['120363000000000011@g.us', '120363000000000001@g.us'],
      ['120363000000000012@g.us', '120363000000000002@g.us'],
    ],
  );
  assert.deepEqual(sent(run, /PATCH \/api\/channels/), [
    { population: 'MEMBERS', requestHandling: 'ACCEPT_OR_REFUSE', isMonitored: true, notes: null },
    { requestHandling: 'FREE', isMonitored: false, notes: null },
  ]);
});

test('the site keeps the latest request of each person on each channel', async () => {
  const run = await imported();
  assert.deepEqual(items(sent(run, /requests$/)), [
    {
      channelJid: '120363000000000011@g.us',
      requesterJid: '900000000000001@lid',
      phone: '+33612345678',
      requestedAt: '2026-10-02T10:00:00.000Z',
      state: 'TO_HANDLE',
      decision: null,
      decidedBy: null,
      decidedAt: null,
      isConform: true,
      reason: null,
      isAfterRefusal: true,
      previousRequests: 1,
      guardianId: run.journal.get('people', 1),
    },
  ]);
  assert.deepEqual(run.report.leftOut('requests'), {
    'an earlier one of the same person on the same channel': 1,
    'past retention': 1,
    'no channel, WhatsApp identifier or date': 1,
  });
});

test('a gap keeps its first and last detection, its state and its notifications', async () => {
  const run = await imported();
  const gaps = items(sent(run, /gaps$/));
  assert.deepEqual(gaps.map(({ seenAt }) => seenAt), ['2026-10-01T06:00:00.000Z', '2026-12-10T06:00:00.000Z']);
  assert.equal(gaps[1]!.state, 'REMINDED');
  assert.equal(gaps[1]!.reason, 'NOT_MEMBER');
  assert.equal(gaps[1]!.guardianId, run.journal.get('people', 2));
  const key = encodeURIComponent('120363000000000011@g.us|33698765432');
  assert.deepEqual(
    run.site.writes.filter(({ call }) => call.endsWith('/notification')),
    [{ call: `POST /api/channels/gaps/${key}/notification`, body: { notifications: 2, notifiedAt: '2026-12-01T09:00:00.000Z' } }],
  );
  assert.deepEqual(run.report.leftOut('gaps'), { 'past retention': 1 });
});

test('neither the report nor the journal holds a WhatsApp identifier', async () => {
  const { report, journal } = await imported();
  const kinds = ['communities', 'channels', 'requests', 'gaps'];
  const kept = kinds.flatMap((kind) => [...journal.sourceIds(kind), ...journal.siteIds(kind)]);
  assert.ok(kept.length > 0);
  for (const value of [report.render(), ...kept]) assert.doesNotMatch(value, /@|\d{9}/);
});
