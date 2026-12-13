import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertMandateHolder, signIn, startEmpty, type TestContext } from '../testing/callers.js';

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
});
