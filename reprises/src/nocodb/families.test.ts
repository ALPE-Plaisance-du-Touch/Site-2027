import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkMemberships, importChildren, importMemberships, importPeople, selectPeople } from './families.ts';
import { NOW, rehearsal, sent, to } from './fixtures/nocodb.ts';
import { importSchools, importYears } from './years.ts';

async function ready() {
  const run = rehearsal();
  await importYears(run);
  await importSchools(run);
  run.site.writes.length = 0;
  return run;
}
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

describe('who is kept', () => {
  test('a family three years after its last one, and whoever still serves', () => {
    const { families, parents, alone } = selectPeople(rehearsal().source, NOW);
    assert.deepEqual(ids(families), ['1', '2']);
    assert.deepEqual(ids(parents), ['1', '2', '4']);
    // 3 is the third parent of a family; 6 had a mandate in 2025-2026.
    assert.deepEqual(ids(alone), ['3', '6']);
  });

  test('2023-2024 is kept until 31 August 2027, in Paris', () => {
    const { source } = rehearsal({
      years: [{ id: '1', fields: { Libellé: '2023-2024' } }],
      families: [{ id: '1', fields: {} }],
      people: [],
      memberships: [{ id: '1', fields: { Famille: to(1), 'Année scolaire': to(1) } }],
    });
    const kept = (now: string) => selectPeople(source, new Date(now)).families.length;
    assert.equal(kept('2027-08-31T21:00:00Z'), 1);
    assert.equal(kept('2027-08-31T22:30:00Z'), 0);
  });
});

describe('families and people', () => {
  test('a family arrives with its two parents in order; what is unreadable is left out and reported', async () => {
    const run = await ready();
    await importPeople(run);
    assert.deepEqual(sent(run, /families$/), [
      { name: 'Martin', notes: 'Déménage en juin' },
      { name: 'Durand', notes: null },
    ]);
    const nothing = { email: null, phone: null, occupation: null, careersForum: null };
    assert.deepEqual(sent(run, /families\/[^/]+\/guardians$/), [
      {
        firstName: 'Camille',
        lastName: 'Martin',
        email: 'camille.martin@example.org',
        phone: '06 12 34 56 78',
        occupation: 'Menuiserie',
        careersForum: 'SPEAKS',
      },
      { firstName: 'Sacha', lastName: 'Petit', ...nothing },
      { firstName: '—', lastName: 'Durand', ...nothing },
    ]);
    assert.deepEqual(sent(run, /POST \/api\/guardians$/).map(({ firstName }) => firstName), ['Alix', 'Lou']);
    assert.deepEqual(run.report.listed('people'), [
      { sourceId: '2', reason: 'e-mail address left out: unreadable' },
      { sourceId: '2', reason: 'phone left out: unreadable' },
      { sourceId: '4', reason: 'first or last name missing: written as a dash' },
      { sourceId: '3', reason: 'third parent of its family: imported without one' },
    ]);
    assert.deepEqual(run.report.leftOut('families'), { 'past retention': 2 });
    assert.deepEqual(run.report.leftOut('people'), { 'past retention': 2 });
  });

  test('each parent keeps the id of its own record, so that the invitation goes to the right one', async () => {
    const run = await ready();
    await importPeople(run);
    const [family] = await run.site.rows('/api/families');
    const guardians = family!.guardians as { id: string }[];
    assert.deepEqual([run.journal.get('people', 1), run.journal.get('people', 2)], ids(guardians));
    assert.deepEqual(sent(run, /invitations$/), [{ guardianIds: [guardians[0]!.id], invitedAt: '2026-10-01T10:00:00.000Z' }]);
  });
});

describe('children and memberships', () => {
  test('one child per school of the last membership; a school the site lacks is typed in full', async () => {
    const run = await ready();
    await importPeople(run);
    await importChildren(run);
    assert.deepEqual(sent(run, /children$/), [
      { schoolId: 'alphonse-daudet' },
      { otherSchool: 'Collège des Nuages' },
      { schoolId: 'la-riviere' },
    ]);
  });

  test('a membership keeps its origin, reference, status, amounts and cheque date', async () => {
    const run = await ready();
    await importPeople(run);
    await importMemberships(run);
    const family = (id: number) => run.journal.get('families', id);
    assert.deepEqual(sent(run, /memberships$/), [
      {
        familyId: family(1),
        firstYear: 2026,
        joinedAt: '2026-09-14T10:00:00.000Z',
        paymentMeans: 'CARD',
        rate: 'Adhésion',
        feeCents: 1200,
        donationCents: 550,
        payerEmail: 'payeur@example.org',
        comment: null,
        origin: 'HELLOASSO',
        status: 'VALIDATED',
        helloAssoRef: '1001',
      },
      {
        familyId: family(1),
        firstYear: 2025,
        joinedAt: '2025-09-10T10:00:00.000Z',
        paymentMeans: 'CHEQUE',
        rate: null,
        donationCents: 0,
        payerEmail: null,
        comment: 'Remis au forum',
        origin: 'MANUAL',
        status: 'VALIDATED',
        paymentReceivedAt: '2025-09-20T12:00:00.000Z',
      },
      {
        familyId: family(2),
        firstYear: 2025,
        joinedAt: '2025-09-12T10:00:00.000Z',
        paymentMeans: 'CHEQUE',
        rate: null,
        donationCents: 0,
        payerEmail: null,
        comment: null,
        origin: 'WORDPRESS',
        status: 'PENDING',
      },
    ]);
    assert.deepEqual(run.report.listed('memberships'), [
      { sourceId: '5', reason: 'no family: left out' },
      { sourceId: '3', reason: 'no payment means: taken as CHEQUE' },
    ]);
    assert.deepEqual(run.report.leftOut('memberships'), { 'its family is not imported': 1, 'no family': 1 });
  });

  test('a HelloAsso reference already on the site is not written twice', async () => {
    const run = await ready();
    const known = await run.site.post<{ id: string }>('/api/memberships', { firstYear: 2026, helloAssoRef: '1001' });
    await importPeople(run);
    run.site.writes.length = 0;
    await importMemberships(run);
    assert.equal(sent(run, /memberships$/).length, 2);
    assert.equal(run.journal.get('memberships', 1), known.id);
    assert.equal(run.report.counts('memberships').skipped, 1);
  });

  test('the check compares the counts of each year and status with the site', async () => {
    const run = await ready();
    await importPeople(run);
    await importMemberships(run);
    await run.site.post('/api/memberships', { firstYear: 2025, status: 'PENDING' });
    await checkMemberships(run);
    assert.deepEqual(run.report.listed('check of memberships'), [
      { sourceId: '2025 VALIDATED', reason: '1 in NocoDB, 1 on the site: same' },
      { sourceId: '2025 PENDING', reason: '1 in NocoDB, 2 on the site: DIFFERENT' },
      { sourceId: '2026 VALIDATED', reason: '1 in NocoDB, 1 on the site: same' },
    ]);
  });
});
