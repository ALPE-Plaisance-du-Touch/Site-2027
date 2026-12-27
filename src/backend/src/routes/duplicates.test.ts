import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, callWithToken, createToken, insertAccount, insertMandateHolder, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/duplicates';

interface Group {
  id: string;
  state: string;
  strength: string;
  proposedKeepId: string;
  guardianIds: string[];
  records: { id: string }[];
}

describe('duplicates', () => {
  let context: TestContext;
  let treasurer: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertMandateHolder(context, 'tresorier', { function: 'TREASURER', body: 'BUREAU' });
    treasurer = await signIn(context, 'tresorier@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const post = (url: string, payload?: object) => call(context, treasurer, { method: 'POST', url, ...(payload && { payload }) });
  const toDecide = async () => (await call(context, treasurer, { url: URL })).json<{ items: Group[] }>().items;

  async function namesakes() {
    const { db } = context.app;
    await db.guardian.createMany({
      data: [
        { id: 'lou-1', firstName: 'Lou', lastName: 'Bernard' },
        { id: 'lou-2', firstName: 'Lou', lastName: 'Bernard', email: 'lou.bernard@example.org' },
      ],
    });
  }

  it('wait for a decision when they share a name only, merged in the direction chosen', async () => {
    await namesakes();
    expect((await post(`${URL}/detect`)).json()).toEqual({ created: 1, merged: 0, failed: 0 });
    const [group] = await toDecide();
    expect(group).toMatchObject({ strength: 'NAME_ONLY', state: 'PENDING', proposedKeepId: 'lou-2' });

    const detail = (await call(context, treasurer, { url: `${URL}/${group?.id}` })).json<Group>();
    expect(detail.records.map(({ id }) => id).sort()).toEqual(['lou-1', 'lou-2']);

    const merged = await post(`${URL}/${group?.id}/merge`, { keepId: 'lou-1' });
    expect(merged.json()).toMatchObject({ state: 'MERGED', decidedBy: { id: 'tresorier' } });
    const [kept] = await context.app.db.guardian.findMany({ where: { lastName: 'Bernard' } });
    expect(kept).toMatchObject({ id: 'lou-1', email: 'lou.bernard@example.org' });
    expect(await toDecide()).toEqual([]);
  });

  describe('seen as one record before they are merged', () => {
    let url: string;
    const preview = async (keepId = 'lou-1') => (await call(context, treasurer, { url: `${url}/preview?keepId=${keepId}` })).json();
    const lou = () => context.app.db.guardian.findUniqueOrThrow({ where: { id: 'lou-1' }, include: { family: true } });

    beforeEach(async () => {
      const { db } = context.app;
      await namesakes();
      await db.school.create({ data: { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' } });
      const child = { rank: 1, schoolId: 'daudet', level: 'CE2' } as const;
      await db.family.create({ data: { id: 'bernard', name: 'Bernard', notes: 'Note A', children: { create: child } } });
      await db.family.create({
        data: { id: 'bernard-roux', name: 'Bernard-Roux', notes: 'Note B', children: { create: [child, { rank: 2, otherSchool: 'Lycée' }] } },
      });
      await db.guardian.update({ where: { id: 'lou-1' }, data: { occupation: 'Libraire', familyId: 'bernard', rank: 'FIRST' } });
      await db.guardian.update({ where: { id: 'lou-2' }, data: { occupation: 'Facteur', familyId: 'bernard-roux', rank: 'FIRST' } });
      await post(`${URL}/detect`);
      url = `${URL}/${(await toDecide())[0]?.id}`;
    });

    it('shows exactly what the merge then writes, and writes nothing itself', async () => {
      const { db } = context.app;
      const shown = await preview();
      expect(shown).toMatchObject({
        keepId: 'lou-1',
        person: { firstName: 'Lou', email: 'lou.bernard@example.org', occupation: 'Libraire' },
        choices: { occupation: ['Libraire', 'Facteur'], phone: [] },
        family: { name: 'Bernard', names: ['Bernard', 'Bernard-Roux'], notes: 'Note A\n\nNote B', removedFamilies: 1 },
      });
      expect(shown.family.children).toEqual([
        { school: 'Daudet', otherSchool: null, level: 'CE2' },
        { school: null, otherSchool: 'Lycée', level: null },
      ]);
      expect(await db.guardian.count({ where: { lastName: 'Bernard' } })).toBe(2);

      expect((await post(`${url}/merge`, { keepId: 'lou-1', fingerprint: shown.fingerprint })).statusCode).toBe(200);
      expect(await lou()).toMatchObject({ ...shown.person, family: { id: 'bernard', name: 'Bernard', notes: 'Note A\n\nNote B' } });
      const children = await db.child.findMany({ orderBy: { rank: 'asc' }, include: { school: true } });
      expect(children.map(({ school, otherSchool, level }) => ({ school: school?.shortName ?? null, otherSchool, level }))).toEqual(shown.family.children);
    });

    it('takes the values corrected by hand over those of the records', async () => {
      const { fingerprint } = await preview();
      const merged = await post(`${url}/merge`, {
        keepId: 'lou-1',
        fingerprint,
        person: { firstName: 'Louise', lastName: 'Bernard', email: null, phone: '06 12 34 56 78', occupation: 'Facteur' },
        family: { name: 'Bernard et Roux', notes: null },
      });
      expect(merged.statusCode, merged.body).toBe(200);
      expect(await lou()).toMatchObject({ firstName: 'Louise', email: null, phone: '+33612345678', occupation: 'Facteur', family: { name: 'Bernard et Roux', notes: null } });
      // The log says which fields, never their values.
      const lines = JSON.stringify(await context.app.db.auditLog.findMany());
      expect(lines).toContain('Personne modifiée à la fusion');
      expect(lines).not.toMatch(/Louise|612345678|Roux/);
    });

    it('is refused when a record changed since, or when a value is wrong, and nothing is merged', async () => {
      const { fingerprint } = await preview();
      expect((await post(`${url}/merge`, { keepId: 'lou-1', person: { phone: 'abc' } })).json()).toMatchObject({ error: 'invalid_phone' });
      await context.app.db.guardian.update({ where: { id: 'lou-2' }, data: { phone: '+33698765432' } });
      expect((await post(`${url}/merge`, { keepId: 'lou-1', fingerprint })).json()).toMatchObject({ error: 'preview_outdated' });
      // Confirmed for one record, sent for the other.
      expect((await post(`${url}/merge`, { keepId: 'lou-2', fingerprint: (await preview()).fingerprint })).json()).toMatchObject({ error: 'preview_outdated' });
      expect(await context.app.db.guardian.count({ where: { lastName: 'Bernard' } })).toBe(2);
    });

    it('keeps the identity behind an account for an administrator to change', async () => {
      await insertAccount(context, 'lou', 'READER', { guardian: { connect: { id: 'lou-2' } } });
      expect(await preview()).toMatchObject({ isLinkedToAccount: true });
      const person = { email: 'autre@example.org' };
      expect((await post(`${url}/merge`, { keepId: 'lou-1', person })).json()).toMatchObject({ error: 'linked_to_account' });
      await insertAccount(context, 'admin', 'ADMIN');
      const admin = await signIn(context, 'admin@example.org');
      expect((await call(context, admin, { method: 'POST', url: `${url}/merge`, payload: { keepId: 'lou-1', person } })).statusCode).toBe(200);
      expect((await lou()).email).toBe('autre@example.org');
    });
  });

  it('are not proposed again once judged different, even when a third record joins', async () => {
    await namesakes();
    await post(`${URL}/detect`);
    const [group] = await toDecide();
    expect((await post(`${URL}/${group?.id}/dismiss`)).json()).toMatchObject({ state: 'DISMISSED' });

    expect((await post(`${URL}/detect`)).json()).toMatchObject({ created: 0 });
    // A third Lou Bernard: proposed with the others, as a new group, never merged by itself.
    await context.app.db.guardian.create({ data: { id: 'lou-3', firstName: 'Lou', lastName: 'Bernard' } });
    expect((await post(`${URL}/detect`)).json()).toMatchObject({ created: 1, merged: 0 });
    const [again] = await toDecide();
    expect(again?.guardianIds).toEqual(['lou-1', 'lou-2', 'lou-3']);

    const decided = await post(`${URL}/${group?.id}/merge`, {});
    expect(decided.json()).toMatchObject({ error: 'already_decided' });
    // Merging the new group would join the two people judged different.
    const refused = await post(`${URL}/${again?.id}/merge`, {});
    expect(refused.json()).toMatchObject({ error: 'dismissed_pair' });
    expect(await context.app.db.guardian.count({ where: { lastName: 'Bernard' } })).toBe(3);
  });

  describe('judged different in the former tool', () => {
    let migration: string;
    let manager: string;
    let admin: string;

    beforeEach(async () => {
      await insertAccount(context, 'admin', 'ADMIN');
      admin = await signIn(context, 'admin@example.org');
      ({ token: migration } = await createToken(context, admin, ['import:write']));
      ({ token: manager } = await createToken(context, admin, ['management:write']));
    });

    const record = (key: string | null, guardianIds: string[]) =>
      key
        ? callWithToken(context, key, { method: 'POST', url: `${URL}/dismissed`, payload: { guardianIds } })
        : call(context, admin, { method: 'POST', url: `${URL}/dismissed`, payload: { guardianIds } });

    it('are never proposed again, never merged', async () => {
      await context.app.db.guardian.createMany({
        data: [
          { id: 'sam-1', firstName: 'Sam', lastName: 'Morel', email: 'sam@example.org' },
          { id: 'sam-2', firstName: 'Sam', lastName: 'Morel', email: 'sam@example.org' },
          { id: 'eli-1', firstName: 'Eli', lastName: 'Roux' },
          { id: 'noa-1', firstName: 'Noa', lastName: 'Blanc' },
        ],
      });

      const strong = await record(migration, ['sam-2', 'sam-1']);
      expect(strong.statusCode, strong.body).toBe(201);
      expect(strong.json()).toMatchObject({ state: 'DISMISSED', strength: 'STRONG', criteria: ['EMAIL', 'NAME'], guardianIds: ['sam-1', 'sam-2'] });
      const unrelated = await record(migration, ['eli-1', 'noa-1']);
      expect(unrelated.json()).toMatchObject({ strength: 'NAME_ONLY', criteria: [], hasSeveralFirstNames: true });
      // Again: nothing changes.
      expect((await record(migration, ['sam-1', 'sam-2'])).statusCode).toBe(200);

      expect((await post(`${URL}/detect`)).json()).toEqual({ created: 0, merged: 0, failed: 0 });
      expect(await context.app.db.guardian.count({ where: { id: { not: 'tresorier' } } })).toBe(4);
      expect(await toDecide()).toEqual([]);
    });

    it('come from a migration only', async () => {
      await namesakes();
      const outcomes = [await record(manager, ['lou-1', 'lou-2']), await record(null, ['lou-1', 'lou-2'])].map((response) => [
        response.statusCode,
        response.json().error,
      ]);
      expect(outcomes).toEqual([
        [403, 'insufficient_scope'],
        [403, 'import_only'],
      ]);
      const unknown = await record(migration, ['lou-1', 'personne']);
      expect([unknown.statusCode, unknown.json().error]).toEqual([400, 'unknown_guardian']);
      expect(await context.app.db.duplicateGroup.count()).toBe(0);
    });
  });
});
