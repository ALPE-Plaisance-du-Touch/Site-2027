import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SCOPES } from '../auth/scopes.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertBureauMember,
  insertMedia,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/mandates';

interface Mandate {
  id: string;
  function: string;
  body: string;
  guardian: { id: string; firstName: string; lastName: string } | null;
  school: { id: string } | null;
  functionEmail: string | null;
  displayConsentAt: string | null;
  endedAt: string | null;
  notes: string | null;
}

describe('mandates', () => {
  let context: TestContext;
  let admin: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
    const { db } = context.app;
    await db.schoolYear.createMany({
      data: [2026, 2027].map((firstYear) => ({ id: `year-${firstYear}`, firstYear })),
    });
    await db.school.create({
      data: {
        id: 'school',
        shortName: 'Jules Verne',
        fullName: 'Collège Jules Verne',
        slug: 'jules-verne',
        type: 'MIDDLE',
        town: 'Plaisance du Touch',
      },
    });
    await db.guardian.createMany({
      data: ['Alix', 'Camille', 'Sacha'].map((firstName) => ({
        id: firstName.toLowerCase(),
        firstName,
        lastName: 'Exemple',
      })),
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const post = (path: string, payload: object = {}) =>
    call(context, admin, { method: 'POST', url: `${URL}${path}`, payload });
  const give = (guardianId: string, held: string, fields: object = {}) =>
    post('', {
      schoolYearId: 'year-2026',
      guardianId,
      function: held,
      body: 'BUREAU',
      ...fields,
    });
  const idOf = async (...args: Parameters<typeof give>) => {
    const response = await give(...args);
    expect(response.statusCode).toBe(201);
    return response.json<Mandate>().id;
  };
  const change = (id: string, payload: object) =>
    call(context, admin, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const renew = () => post('/renew', { schoolYearId: 'year-2027' });

  async function team(schoolYearId = 'year-2026'): Promise<Mandate[]> {
    const response = await call(context, admin, { url: URL, query: { schoolYearId } });
    return response.json<{ items: Mandate[] }>().items;
  }
  const functions = async (schoolYearId?: string) =>
    (await team(schoolYearId)).map((mandate) => mandate.function);
  const outcome = (response: { statusCode: number; json: () => { error?: string } }) => [
    response.statusCode,
    response.json().error,
  ];

  it('are listed by body, in the order they were given', async () => {
    await give('sacha', 'BOARD_MEMBER', { body: 'BOARD' });
    await give('camille', 'PRESIDENT', { functionEmail: 'presidence@example.org' });
    await give('alix', 'VICE_PRESIDENT_MIDDLE', { schoolId: 'school' });

    expect(await team()).toMatchObject([
      {
        schoolYear: { id: 'year-2026', label: '2026-2027' },
        guardian: { id: 'camille', firstName: 'Camille', lastName: 'Exemple' },
        function: 'PRESIDENT',
        body: 'BUREAU',
        school: null,
        functionEmail: 'presidence@example.org',
        displayConsentAt: null,
        endedAt: null,
      },
      { function: 'VICE_PRESIDENT_MIDDLE', school: { id: 'school', shortName: 'Jules Verne' } },
      { function: 'BOARD_MEMBER', body: 'BOARD' },
    ]);
    expect(await team('year-2027')).toEqual([]);
  });

  it('move by one place within their body', async () => {
    const president = await idOf('camille', 'PRESIDENT');
    await give('alix', 'TREASURER');
    const gone = await idOf('alix', 'WEBMASTER');
    const secretary = await idOf('sacha', 'SECRETARY');
    const member = await idOf('sacha', 'BOARD_MEMBER', { body: 'BOARD' });
    await post(`/${gone}/end`);

    await post(`/${president}/move`, { direction: 'down' });
    // Over the ended mandate, which nobody sees in this list.
    await post(`/${secretary}/move`, { direction: 'up' });
    // Already at the edge of their body.
    await post(`/${member}/move`, { direction: 'up' });
    await post(`/${member}/move`, { direction: 'down' });

    const inForce = (await team()).filter(({ endedAt }) => !endedAt);
    expect(inForce.map((mandate) => mandate.function)).toEqual([
      'TREASURER',
      'SECRETARY',
      'PRESIDENT',
      'BOARD_MEMBER',
    ]);
    expect(outcome(await post(`/${gone}/move`, { direction: 'up' }))).toEqual([
      409,
      'mandate_ended',
    ]);
  });

  it('keep an exact order with simultaneous moves', async () => {
    const ids: string[] = [];
    for (const held of ['PRESIDENT', 'TREASURER', 'SECRETARY', 'WEBMASTER']) {
      ids.push(await idOf('camille', held));
    }

    await Promise.all(ids.map((id) => post(`/${id}/move`, { direction: 'down' })));

    const positions = await context.app.db.mandate.findMany({ select: { position: true } });
    expect(positions.map(({ position }) => position).sort()).toEqual([1, 2, 3, 4]);
  });

  it('concern a school for a vice-presidency only', async () => {
    const id = await idOf('alix', 'VICE_PRESIDENT_MIDDLE', { schoolId: 'school' });

    const refused = [
      await give('camille', 'PRESIDENT', { schoolId: 'school' }),
      await change(id, { function: 'PRESIDENT' }),
    ];

    for (const response of refused) {
      expect(outcome(response)).toEqual([409, 'school_not_allowed']);
    }
    expect(await functions()).toEqual(['VICE_PRESIDENT_MIDDLE']);
    const allowed = await change(id, { function: 'PRESIDENT', schoolId: null });
    expect(allowed.json()).toMatchObject({ function: 'PRESIDENT', school: null });
  });

  it('refuse what does not exist', async () => {
    const refused = [
      await give('nobody', 'PRESIDENT'),
      await give('alix', 'PRESIDENT', { schoolYearId: 'never' }),
      await give('alix', 'VICE_PRESIDENT_HIGH', { schoolId: 'nowhere' }),
      await post('/renew', { schoolYearId: 'never' }),
    ];
    for (const response of refused) expect(outcome(response)).toEqual([409, 'unknown_reference']);
    expect(await functions()).toEqual([]);
  });

  it('give a function to a person once, unless it has ended', async () => {
    const first = await idOf('camille', 'PRESIDENT');
    const other = await idOf('camille', 'TREASURER');

    expect(outcome(await give('camille', 'PRESIDENT'))).toEqual([409, 'mandate_exists']);
    expect(outcome(await change(other, { function: 'PRESIDENT' }))).toEqual([
      409,
      'mandate_exists',
    ]);
    await post(`/${first}/end`);
    expect((await give('camille', 'PRESIDENT')).statusCode).toBe(201);
  });

  it('never change hands nor year', async () => {
    const id = await idOf('camille', 'PRESIDENT', { displayConsent: true });

    await change(id, { guardianId: 'alix', schoolYearId: 'year-2027', notes: 'Essai' });

    expect(await team()).toMatchObject([{ id, guardian: { id: 'camille' }, notes: 'Essai' }]);
  });

  it('date the display consent, and forget it when it is withdrawn', async () => {
    const id = await idOf('camille', 'PRESIDENT');

    const given = (await change(id, { displayConsent: true })).json<Mandate>();
    const unrelated = (await change(id, { displayConsent: true, notes: 'x' })).json<Mandate>();
    const withdrawn = (await change(id, { displayConsent: false })).json<Mandate>();

    expect(Date.parse(given.displayConsentAt ?? '')).toBeGreaterThan(Date.now() - 60_000);
    expect(unrelated.displayConsentAt).toBe(given.displayConsentAt);
    expect(withdrawn.displayConsentAt).toBeNull();
  });

  it('show their photo on the public team only with the display consent', async () => {
    await insertMedia(context, 'face', { altText: 'Portrait' });
    await insertMedia(context, 'other-face', { altText: 'Portrait' });
    await insertMedia(context, 'report', { kind: 'DOCUMENT' });
    await context.app.db.settings.create({
      data: { roleEmails: { TREASURER: 'tresorerie@alpe.example.org', PRESIDENT: 'non@alpe.example.org' } },
    });
    const shown = await idOf('alix', 'PRESIDENT', {
      photoId: 'face',
      displayConsent: true,
      functionEmail: 'presidence@alpe.example.org',
    });
    const hidden = await idOf('camille', 'TREASURER', { photoId: 'other-face' });
    expect((await give('sacha', 'SECRETARY', { photoId: 'report' })).statusCode).toBe(400);

    const team = async () =>
      (await context.app.inject({ url: '/api/public/team' })).json<{
        bureau: { id: string; name: string | null; photoId: string | null; functionEmail: string | null }[];
        files: Record<string, unknown>;
      }>();
    const before = await team();
    expect(before.bureau).toEqual([
      expect.objectContaining({ id: shown, name: 'Alix Exemple', photoId: 'face', functionEmail: 'presidence@alpe.example.org' }),
      expect.objectContaining({ id: hidden, name: null, photoId: null, functionEmail: 'tresorerie@alpe.example.org' }),
    ]);
    expect(Object.keys(before.files)).toEqual(['face']);

    // In use: named by its function and year, never by the person, and kept from deletion.
    const file = await call(context, admin, { url: '/api/media/face' });
    expect(file.json<{ uses: unknown[] }>().uses).toEqual([
      { kind: 'MANDATE', id: shown, title: 'Présidence, 2026-2027' },
    ]);
    expect((await call(context, admin, { method: 'DELETE', url: '/api/media/face' })).statusCode).toBe(409);

    expect((await change(shown, { displayConsent: false })).statusCode).toBe(200);
    const after = await team();
    expect(after.bureau[0]).toMatchObject({ name: null, photoId: null });
    expect(after.files).toEqual({});

    expect((await change(shown, { photoId: null })).json<{ photoId: string | null }>().photoId).toBeNull();
    expect((await call(context, admin, { method: 'DELETE', url: `${URL}/${hidden}` })).statusCode).toBe(204);
    expect(await context.app.db.mediaUse.count()).toBe(0);
  });

  it('end once, stay in the archive and can no longer change', async () => {
    const id = await idOf('camille', 'PRESIDENT');

    const ended = (await post(`/${id}/end`)).json<Mandate>();
    const again = (await post(`/${id}/end`)).json<Mandate>();

    expect(ended.endedAt).not.toBeNull();
    expect(again.endedAt).toBe(ended.endedAt);
    expect(outcome(await change(id, { notes: 'x' }))).toEqual([409, 'mandate_ended']);
    expect(await functions()).toEqual(['PRESIDENT']);
  });

  describe('renewed from the previous year', () => {
    it('keep people, functions and order, not consent nor notes', async () => {
      await give('camille', 'PRESIDENT', {
        displayConsent: true,
        notes: 'Privé',
        functionEmail: 'presidence@example.org',
      });
      await give('alix', 'VICE_PRESIDENT_MIDDLE', { schoolId: 'school' });
      await give('sacha', 'BOARD_MEMBER', { body: 'BOARD' });

      expect((await renew()).json()).toEqual({ renewed: 3 });

      expect(await team('year-2027')).toMatchObject([
        {
          guardian: { id: 'camille' },
          function: 'PRESIDENT',
          functionEmail: 'presidence@example.org',
          displayConsentAt: null,
          notes: null,
        },
        { guardian: { id: 'alix' }, school: { id: 'school' } },
        { guardian: { id: 'sacha' }, body: 'BOARD' },
      ]);
      expect((await team())[0]).toMatchObject({ notes: 'Privé' });
    });

    it('leave out ended mandates and deleted people', async () => {
      await post(`/${await idOf('camille', 'PRESIDENT')}/end`);
      await give('alix', 'TREASURER');
      await give('sacha', 'SECRETARY');
      await call(context, admin, { method: 'DELETE', url: '/api/guardians/alix' });

      await renew();

      expect(await functions('year-2027')).toEqual(['SECRETARY']);
    });

    it('are never duplicated, even by simultaneous renewals', async () => {
      await give('camille', 'PRESIDENT');
      await give('sacha', 'SECRETARY');

      await Promise.all([renew(), renew(), renew()]);
      expect(await functions('year-2027')).toEqual(['PRESIDENT', 'SECRETARY']);

      // Ended in the new year: renewing again must not bring it back.
      const [president] = await team('year-2027');
      await post(`/${president?.id}/end`);
      expect((await renew()).json()).toEqual({ renewed: 0 });
      expect(await functions('year-2027')).toEqual(['PRESIDENT', 'SECRETARY']);
    });
  });

  it('keep their school year and their school from being deleted', async () => {
    await give('alix', 'VICE_PRESIDENT_MIDDLE', { schoolId: 'school' });
    const remove = async (url: string) =>
      outcome(await call(context, admin, { method: 'DELETE', url }));

    expect(await remove('/api/school-years/year-2026')).toEqual([409, 'year_in_use']);
    expect(await remove('/api/schools/school')).toEqual([409, 'school_in_use']);
    expect(await context.app.db.auditLog.count({ where: { action: 'DELETE' } })).toBe(0);
    expect((await team())[0]?.school).toMatchObject({ id: 'school' });
  });

  it('are deleted after an entry error', async () => {
    const id = await idOf('camille', 'PRESIDENT');
    const response = await call(context, admin, { method: 'DELETE', url: `${URL}/${id}` });

    expect(response.statusCode).toBe(204);
    expect(await functions()).toEqual([]);
  });

  it('leave lines that say who received a right, by identifier only', async () => {
    const id = await idOf('camille', 'PRESIDENT', { functionEmail: 'a@example.org' });
    await change(id, { functionEmail: 'b@example.org', notes: 'Camille', body: 'BOARD' });
    await post(`/${id}/end`);

    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: 'MANDATE' },
      orderBy: { id: 'asc' },
    });

    expect(lines.map(({ action, summary }) => [action, summary])).toEqual([
      ['CREATE', 'Mandat créé : Présidence, 2026-2027'],
      ['UPDATE', 'Mandat modifié : instance, adresse de fonction, notes internes'],
      ['END', 'Fin du mandat : Présidence, 2026-2027'],
    ]);
    expect(lines[0]?.changes).toEqual([{ field: 'guardianId', from: null, to: 'camille' }]);
    expect(lines[1]?.changes).toEqual([
      { field: 'body', from: 'BUREAU', to: 'BOARD' },
      { field: 'functionEmail' },
      { field: 'notes' },
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/Camille|Exemple|example\.org/);
  });

  it('are closed to every token but an administrator’s migration token', async () => {
    const { token } = await createToken(context, admin, SCOPES.filter((scope) => scope !== 'import:write'));
    const { token: reference } = await createToken(context, admin, ['reference:write']);
    const year = { schoolYearId: 'year-2026' };
    const payload = { ...year, guardianId: 'alix', function: 'PRESIDENT', body: 'BUREAU' };

    const statuses = [
      await callWithToken(context, token, { url: URL, query: year }),
      await callWithToken(context, token, { method: 'POST', url: URL, payload }),
      await callWithToken(context, reference, { method: 'POST', url: URL, payload }),
    ].map(({ statusCode }) => statusCode);

    expect(statuses).toEqual([403, 403, 403]);
    expect(await functions()).toEqual([]);
  });

  it('of past years come from a migration', async () => {
    await context.app.db.schoolYear.create({ data: { id: 'year-2019', firstYear: 2019 } });
    const { token } = await createToken(context, admin, ['import:write']);
    const response = await callWithToken(context, token, {
      method: 'POST',
      url: URL,
      payload: { schoolYearId: 'year-2019', guardianId: 'alix', function: 'TREASURER', body: 'BUREAU' },
    });
    expect(response.statusCode).toBe(201);
    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'MANDATE' } });
    expect(line).toMatchObject({ authorType: 'TOKEN' });

    // Owned by a member of the bureau who is not an administrator, it gives nothing.
    await insertBureauMember(context, 'secretary');
    await context.app.db.apiToken.updateMany({ data: { ownerId: 'secretary' } });
    const refused = await callWithToken(context, token, { url: URL, query: { schoolYearId: 'year-2019' } });
    expect(refused.statusCode).toBe(403);
  });
});
