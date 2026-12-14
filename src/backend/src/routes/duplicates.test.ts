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
