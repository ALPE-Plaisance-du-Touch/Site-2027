import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/guardians';

const CAMILLE = { firstName: 'Camille', lastName: 'Martin', email: 'famille@example.org' };
const SACHA = { firstName: 'Sacha', lastName: 'Durand', email: 'famille@example.org' };

describe('guardians', () => {
  let context: TestContext;
  let admin: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, admin, { method: 'POST', url: URL, payload });
  const idOf = async (payload: object) => (await create(payload)).json<{ id: string }>().id;

  async function insertMandate(guardianId: string) {
    const { db } = context.app;
    const year = await db.schoolYear.create({ data: { firstYear: 2026 } });
    return db.mandate.create({
      data: {
        schoolYearId: year.id,
        guardianId,
        function: 'PRESIDENT',
        body: 'BUREAU',
        position: 1,
        notes: 'Joindre Camille le soir',
        functionEmail: 'camille.presidence@example.org',
        displayConsentAt: new Date(),
      },
    });
  }

  async function names(search: string) {
    const response = await call(context, admin, { url: URL, query: { search } });
    return response
      .json<{ items: { firstName: string }[] }>()
      .items.map(({ firstName }) => firstName);
  }

  it('may share an address, and are found by any part of their name', async () => {
    const created = await create({ ...CAMILLE, firstName: ' Camille ', email: 'Famille@Example.org' });
    await create(SACHA);
    await create({ firstName: 'Lou', lastName: 'Petit' });

    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject(CAMILLE);
    expect(await names('')).toEqual(['Sacha', 'Camille', 'Lou']);
    expect(await names('martin cam')).toEqual(['Camille']);
    expect(await names('famille@')).toEqual(['Sacha', 'Camille']);
    expect(await names('personne')).toEqual([]);
  });

  it.each([{ firstName: ' ' }, { lastName: '' }, { email: 'camille' }])(
    'refuse %o',
    async (wrong) => {
      expect((await create({ ...CAMILLE, ...wrong })).statusCode).toBe(400);
      expect(await context.app.db.guardian.count()).toBe(0);
    },
  );

  it('show everything stored about them, mandates included', async () => {
    const id = await idOf(CAMILLE);
    await insertMandate(id);

    const response = await call(context, admin, { url: `${URL}/${id}` });

    expect(response.json()).toMatchObject({
      ...CAMILLE,
      mandates: [
        {
          function: 'PRESIDENT',
          schoolYear: { label: '2026-2027' },
          notes: 'Joindre Camille le soir',
          functionEmail: 'camille.presidence@example.org',
          displayConsentAt: expect.any(String),
        },
      ],
    });
  });

  it('leave their functions behind, and nothing about them, when deleted', async () => {
    const id = await idOf(CAMILLE);
    const { id: mandateId } = await insertMandate(id);

    const response = await call(context, admin, { method: 'DELETE', url: `${URL}/${id}` });

    expect(response.statusCode).toBe(204);
    expect(await context.app.db.mandate.findMany()).toMatchObject([
      {
        id: mandateId,
        function: 'PRESIDENT',
        guardianId: null,
        notes: null,
        functionEmail: null,
        displayConsentAt: null,
      },
    ]);
    const read = await call(context, admin, { url: `/api/mandates/${mandateId}` });
    expect(read.json()).toMatchObject({ function: 'PRESIDENT', guardian: null });
  });

  it('are never named in the stored log', async () => {
    const id = await idOf(CAMILLE);
    const change = (payload: object) =>
      call(context, admin, { method: 'PATCH', url: `${URL}/${id}`, payload });
    await change({ lastName: 'Martin-Petit', email: null });
    await change({ lastName: 'Martin-Petit' });
    await call(context, admin, { method: 'DELETE', url: `${URL}/${id}` });

    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: 'GUARDIAN' },
      orderBy: { id: 'asc' },
    });

    expect(lines.map(({ summary }) => summary)).toEqual([
      'Personne créée',
      'Personne modifiée : nom, adresse e-mail',
      'Personne supprimée',
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/Camille|Martin|example\.org/);
  });

  it('are named to administrators who read the log, not to tokens', async () => {
    const id = await idOf(CAMILLE);
    const { token } = await createToken(context, admin, ['audit:read']);
    const request = { url: '/api/audit-log', query: { objectType: 'GUARDIAN' } };

    const signedIn = await call(context, admin, request);
    const program = await callWithToken(context, token, request);

    expect(signedIn.json().items).toMatchObject([{ object: { id, name: 'Camille Martin' } }]);
    expect(program.json().items).toMatchObject([{ object: { id, name: null } }]);
    expect(program.body).not.toContain('Martin');
  });

  it('take a phone and an occupation from a migration only', async () => {
    const { token } = await createToken(context, admin, ['reference:write', 'import:write']);
    const { token: other } = await createToken(context, admin, ['reference:write']);
    const full = { ...CAMILLE, phone: '06 12 34 56 78', occupation: 'Boulange', careersForum: 'SPEAKS' };
    const send = (with_: string, payload: object) => callWithToken(context, with_, { method: 'POST', url: URL, payload });

    const { id } = (await send(token, full)).json<{ id: string }>();
    expect(await context.app.db.guardian.findUnique({ where: { id } })).toMatchObject({
      phone: '+33612345678',
      occupation: 'Boulange',
      careersForum: 'SPEAKS',
      familyId: null,
    });
    expect((await send(token, { ...CAMILLE, phone: '12' })).json()).toMatchObject({ error: 'invalid_phone' });
    for (const refused of [await send(other, full), await create(full)]) {
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'import_only' });
    }
    expect(await context.app.db.guardian.count()).toBe(1);
  });

  it('are created and corrected by a token with reference:write, without a family', async () => {
    const { token, id: tokenId } = await createToken(context, admin, ['reference:read', 'reference:write']);
    const { token: reader } = await createToken(context, admin, ['reference:read']);

    const created = await callWithToken(context, token, { method: 'POST', url: URL, payload: CAMILLE });
    expect(created.statusCode, created.body).toBe(201);
    const { id } = created.json<{ id: string }>();
    const corrected = await callWithToken(context, token, { method: 'PATCH', url: `${URL}/${id}`, payload: { lastName: 'Martinez' } });
    expect(corrected.json()).toMatchObject({ lastName: 'Martinez' });
    expect((await context.app.db.guardian.findUnique({ where: { id } }))?.familyId).toBeNull();
    const listed = await callWithToken(context, reader, { url: URL, query: { search: 'Martinez' } });
    expect(listed.json<{ items: { id: string }[] }>().items.map((person) => person.id)).toEqual([id]);
    const lines = await context.app.db.auditLog.findMany({ where: { objectType: 'GUARDIAN' } });
    expect(lines.every(({ authorType, authorId }) => authorType === 'TOKEN' && authorId === tokenId)).toBe(true);

    // Reading only, then everything about them and deleting them: refused.
    const refused = [
      await callWithToken(context, reader, { method: 'POST', url: URL, payload: SACHA }),
      await callWithToken(context, token, { url: `${URL}/${id}` }),
      await callWithToken(context, token, { method: 'DELETE', url: `${URL}/${id}` }),
    ].map(({ statusCode }) => statusCode);
    expect(refused).toEqual([403, 403, 403]);
  });
});
