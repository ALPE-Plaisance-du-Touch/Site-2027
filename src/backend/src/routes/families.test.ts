import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear } from '../reference/school-years.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertBureauMember,
  insertMandateHolder,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/families';

interface Family {
  id: string;
  name: string;
  guardians: { id: string; firstName: string; phone: string | null; rank: string; isLinkedToAccount: boolean }[];
  children: { id: string; rank: number; school: { shortName: string } | null; otherSchool: string | null; level: string | null }[];
}

describe('families', () => {
  let context: TestContext;
  let treasurer: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertMandateHolder(context, 'tresorier', { function: 'TREASURER', body: 'BUREAU' });
    treasurer = await signIn(context, 'tresorier@example.org');
    await context.app.db.school.create({
      data: { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' },
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const as = (cookie: string) => ({
    get: (url: string, query: Record<string, string> = {}) => call(context, cookie, { url, query }),
    post: (url: string, payload: object) => call(context, cookie, { method: 'POST', url, payload }),
    patch: (url: string, payload: object) => call(context, cookie, { method: 'PATCH', url, payload }),
    delete: (url: string) => call(context, cookie, { method: 'DELETE', url }),
  });

  async function newFamily(cookie = treasurer): Promise<Family> {
    const response = await as(cookie).post(URL, {
      name: 'Martin',
      parent: { firstName: 'Camille', lastName: 'Martin', email: 'Camille@Example.org', phone: '06 12 34 56 78' },
    });
    expect(response.statusCode).toBe(201);
    return response.json<Family>();
  }

  it('hold two parents at most, the second taking the first place when the first leaves', async () => {
    const family = await newFamily();
    expect(family.guardians).toMatchObject([{ firstName: 'Camille', phone: '+33612345678', rank: 'FIRST' }]);

    const second = await as(treasurer).post(`${URL}/${family.id}/guardians`, { firstName: 'Dominique', lastName: 'Martin' });
    expect(second.json<Family>().guardians.map(({ rank }) => rank)).toEqual(['FIRST', 'SECOND']);

    const third = await as(treasurer).post(`${URL}/${family.id}/guardians`, { firstName: 'Alex', lastName: 'Martin' });
    expect(third.statusCode).toBe(409);
    expect(third.json()).toMatchObject({ error: 'family_full' });

    const [first] = family.guardians;
    const after = await as(treasurer).delete(`${URL}/${family.id}/guardians/${first?.id}`);
    expect(after.json<Family>().guardians).toMatchObject([{ firstName: 'Dominique', rank: 'FIRST' }]);
    // The person stays known.
    expect(await context.app.db.guardian.count({ where: { id: first?.id ?? '' } })).toBe(1);
  });

  it('are found by a parent’s name, address or phone, whatever its writing', async () => {
    const family = await newFamily();
    for (const search of ['camille', 'Martin Camille', 'camille@example', '0033612345678', '06.12.34.56.78']) {
      const found = await as(treasurer).get(URL, { search });
      expect(found.json<{ items: { id: string }[] }>().items.map(({ id }) => id), search).toEqual([family.id]);
    }
    const none = await as(treasurer).get(URL, { search: '07 00 00 00 00' });
    expect(none.json<{ total: number }>().total).toBe(0);
  });

  it('refuse a phone that is not one', async () => {
    const family = await newFamily();
    const [parent] = family.guardians;
    const response = await as(treasurer).patch(`${URL}/${family.id}/guardians/${parent?.id}`, { phone: '12 34' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_phone' });
  });

  it('count their children from 1, at a school of the list or typed in full, and close the gap of one removed', async () => {
    const family = await newFamily();
    const add = (payload: object) => as(treasurer).post(`${URL}/${family.id}/children`, payload);
    await add({ schoolId: 'daudet', level: 'CE2' });
    await add({ otherSchool: '  École Saint-Exupéry ' });
    const third = await add({ schoolId: 'daudet', otherSchool: 'ignorée', level: 'CP' });
    expect(third.json<Family>().children).toMatchObject([
      { rank: 1, school: { shortName: 'Daudet' }, level: 'CE2' },
      { rank: 2, school: null, otherSchool: 'École Saint-Exupéry' },
      { rank: 3, otherSchool: null, level: 'CP' },
    ]);

    expect((await add({ level: 'CP' })).json()).toMatchObject({ error: 'school_required' });
    expect((await add({ schoolId: 'inconnue' })).json()).toMatchObject({ error: 'unknown_school' });

    const second = third.json<Family>().children[1];
    const after = await as(treasurer).delete(`${URL}/${family.id}/children/${second?.id}`);
    expect(after.json<Family>().children.map(({ rank, level }) => [rank, level])).toEqual([
      [1, 'CE2'],
      [2, 'CP'],
    ]);
  });

  it('name the changed fields in the log, never their values', async () => {
    const family = await newFamily();
    const [parent] = family.guardians;
    await as(treasurer).patch(`${URL}/${family.id}/guardians/${parent?.id}`, { phone: '07 11 22 33 44', occupation: 'Infirmière' });

    const line = await context.app.db.auditLog.findFirst({
      where: { objectType: 'GUARDIAN', objectId: parent?.id ?? '', action: 'UPDATE' },
    });
    expect(line?.summary).toBe('Personne modifiée : téléphone, métier');
    expect(line?.changes).toEqual([{ field: 'phone' }, { field: 'occupation' }]);
    const everything = JSON.stringify(await context.app.db.auditLog.findMany());
    for (const secret of ['0711', '711223344', 'Infirmière', 'Camille', 'camille@example.org']) {
      expect(everything).not.toContain(secret);
    }
  });

  it('keep a parent’s mandates when the parent joins a family, and the parents when the family goes', async () => {
    await insertBureauMember(context, 'secretaire');
    const family = await newFamily();
    const joined = await as(treasurer).post(`${URL}/${family.id}/guardians`, { guardianId: 'secretaire' });
    expect(joined.statusCode).toBe(201);
    expect(await context.app.db.mandate.count({ where: { guardianId: 'secretaire' } })).toBe(1);

    const other = await as(treasurer).post(URL, { name: 'Autre' });
    const twice = await as(treasurer).post(`${URL}/${other.json<Family>().id}/guardians`, { guardianId: 'secretaire' });
    expect(twice.json()).toMatchObject({ error: 'in_another_family' });

    expect((await as(treasurer).delete(`${URL}/${family.id}`)).statusCode).toBe(204);
    expect(await context.app.db.guardian.count({ where: { familyId: null } })).toBeGreaterThanOrEqual(2);
    expect(await context.app.db.mandate.count({ where: { guardianId: 'secretaire' } })).toBe(1);
  });

  it('protect the identity of a person linked to an account, from all but an administrator', async () => {
    await insertBureauMember(context, 'secretaire');
    const family = await newFamily();
    await as(treasurer).post(`${URL}/${family.id}/guardians`, { guardianId: 'secretaire' });

    const renamed = await as(treasurer).patch(`${URL}/${family.id}/guardians/secretaire`, { firstName: 'Autre' });
    expect(renamed.statusCode).toBe(403);
    const phone = await as(treasurer).patch(`${URL}/${family.id}/guardians/secretaire`, { phone: '0612345679' });
    expect(phone.statusCode).toBe(200);
  });

  describe('are opened', () => {
    it('to the treasury and the bureau of the year, and to administrators', async () => {
      await insertBureauMember(context, 'secretaire');
      await insertAccount(context, 'admin', 'ADMIN');
      for (const email of ['secretaire@example.org', 'admin@example.org']) {
        const cookie = await signIn(context, email);
        expect((await as(cookie).get(URL)).statusCode, email).toBe(200);
      }
    });

    it('neither to editors and readers, nor to last year’s treasurer', async () => {
      await insertAccount(context, 'editeur', 'EDITOR');
      await insertMandateHolder(context, 'ancien', { function: 'TREASURER', body: 'BUREAU' }, currentFirstYear() - 1);
      for (const email of ['editeur@example.org', 'ancien@example.org']) {
        const cookie = await signIn(context, email);
        expect((await as(cookie).get(URL)).statusCode, email).toBe(403);
      }
    });

    it('to a token with the management scopes, within its owner’s rights', async () => {
      await insertAccount(context, 'admin', 'ADMIN');
      const admin = await signIn(context, 'admin@example.org');
      const { token: reader } = await createToken(context, admin, ['management:read']);
      expect((await callWithToken(context, reader, { url: URL })).statusCode).toBe(200);
      const created = await callWithToken(context, reader, { method: 'POST', url: URL, payload: { name: 'Jeton' } });
      expect(created.statusCode).toBe(403);
    });

    it('with the treasury right in the session', async () => {
      const session = await as(treasurer).get('/api/session');
      expect(session.json()).toMatchObject({ isTreasurer: true, isBureauMember: true });
    });
  });
});
