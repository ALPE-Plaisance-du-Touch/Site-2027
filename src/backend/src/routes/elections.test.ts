import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear } from '../reference/school-years.js';
import { call, insertAccount, insertBureauMember, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/elections';

interface List {
  id: string;
  expressed: number | null;
  turnout: number | null;
  missingTitulars: number | null;
  toRemind: number;
  candidates: { id: string; firstName: string; feeStatus: string }[];
}

describe('elections', () => {
  let context: TestContext;
  let bureau: string;
  const year = currentFirstYear();

  beforeEach(async () => {
    context = await startEmpty();
    await insertBureauMember(context, 'secretaire');
    bureau = await signIn(context, 'secretaire@example.org');
    const { db } = context.app;
    await db.schoolYear.upsert({ where: { firstYear: year - 1 }, create: { firstYear: year - 1 }, update: {} });
    await db.school.createMany({
      data: [
        { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' },
        { id: 'verne', shortName: 'Jules Verne', fullName: 'Collège Jules Verne', slug: 'verne', type: 'MIDDLE', town: 'Plaisance' },
      ],
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const as = (cookie: string) => ({
    get: (url: string) => call(context, cookie, { url }),
    post: (url: string, payload: object) => call(context, cookie, { method: 'POST', url, payload }),
    patch: (url: string, payload: object) => call(context, cookie, { method: 'PATCH', url, payload }),
  });

  async function newList(schoolId: string, firstYear = year): Promise<List> {
    const response = await as(bureau).post(URL, { schoolId, firstYear });
    expect(response.statusCode, response.body).toBe(201);
    return response.json<List>();
  }

  it('compute the expressed votes, the turnout and the seats left without a titular', async () => {
    const list = await newList('daudet');
    expect((await as(bureau).post(URL, { schoolId: 'daudet', firstYear: year })).json()).toMatchObject({ error: 'list_exists' });

    await as(bureau).post(`${URL}/${list.id}/candidates`, { firstName: 'Camille', lastName: 'Martin', role: 'HEAD_OF_LIST', result: 'TITULAR' });
    const filled = await as(bureau).patch(`${URL}/${list.id}`, { registered: 400, voters: 130, blankOrInvalid: 10, seatsAlpe: 3 });
    expect(filled.json()).toMatchObject({ expressed: 120, turnout: 32.5, missingTitulars: 2, candidateCount: 1 });

    const typed = await as(bureau).patch(`${URL}/${list.id}`, { registered: null, voters: null, turnoutPercent: 41 });
    expect(typed.json()).toMatchObject({ expressed: null, turnout: 41 });
  });

  it('show on the public page no one beyond what the list chose', async () => {
    const list = await newList('daudet');
    for (const candidate of [
      { firstName: 'Camille', lastName: 'Martin', role: 'HEAD_OF_LIST', result: 'TITULAR' },
      { firstName: 'Lou', lastName: 'Bernard', result: 'SUBSTITUTE' },
      { firstName: 'Sam', lastName: 'Roux', result: 'NOT_ELECTED' },
    ]) {
      await as(bureau).post(`${URL}/${list.id}/candidates`, candidate);
    }
    const shown = async () => (await context.app.inject({ url: '/api/public/schools/daudet' })).json<{ representatives: unknown[] }>().representatives;

    expect(await shown()).toEqual([]);
    await as(bureau).patch(`${URL}/${list.id}`, { shown: 'HEAD_OF_LIST', nameFormat: 'INITIAL' });
    expect(await shown()).toEqual([{ name: 'Camille M.', isHeadOfList: true, result: 'TITULAR' }]);
    await as(bureau).patch(`${URL}/${list.id}`, { shown: 'FULL_LIST', nameFormat: 'FULL' });
    expect(await shown()).toEqual([
      { name: 'Camille MARTIN', isHeadOfList: true, result: 'TITULAR' },
      { name: 'Lou BERNARD', isHeadOfList: false, result: 'SUBSTITUTE' },
    ]);
  });

  it('tell whether a candidate’s family has paid, and list those to remind', async () => {
    const { db } = context.app;
    const thisYear = await db.schoolYear.findUniqueOrThrow({ where: { firstYear: year } });
    const paid = await db.family.create({
      data: {
        name: 'Martin',
        guardians: { create: { id: 'camille', firstName: 'Camille', lastName: 'Martin', rank: 'FIRST' } },
        memberships: { create: { schoolYearId: thisYear.id, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', origin: 'MANUAL' } },
      },
    });
    await db.family.create({ data: { name: 'Roux', guardians: { create: { id: 'sam', firstName: 'Sam', lastName: 'Roux', rank: 'FIRST' } } } });
    const list = await newList('daudet');
    await as(bureau).post(`${URL}/${list.id}/candidates`, { firstName: 'Camille', lastName: 'Martin', guardianId: 'camille' });
    await as(bureau).post(`${URL}/${list.id}/candidates`, { firstName: 'Sam', lastName: 'Roux', guardianId: 'sam' });
    const read = (await as(bureau).get(`${URL}/${list.id}`)).json<List>();
    expect(read.candidates.map(({ firstName, feeStatus }) => [firstName, feeStatus])).toEqual([
      ['Camille', 'UP_TO_DATE'],
      ['Sam', 'TO_REMIND'],
    ]);
    expect(read.toRemind).toBe(1);
    const reminders = (await as(bureau).get(`${URL}/reminders`)).json<{ items: { firstName: string; list: { school: { shortName: string } } }[] }>();
    expect(reminders.items.map(({ firstName, list: { school } }) => [firstName, school.shortName])).toEqual([['Sam', 'Daudet']]);
    expect(paid.id).toBeDefined();
  });

  describe('a head of list', () => {
    async function headOf(schoolId: string, firstYear = year): Promise<string> {
      const list = await newList(schoolId, firstYear);
      await context.app.db.guardian.create({ data: { id: 'tete', firstName: 'Alix', lastName: 'Tête' } });
      await as(bureau).post(`${URL}/${list.id}/candidates`, { firstName: 'Alix', lastName: 'Tête', role: 'HEAD_OF_LIST', guardianId: 'tete' });
      await insertAccount(context, 'alix', 'READER', { guardian: { connect: { id: 'tete' } } });
      return signIn(context, 'alix@example.org');
    }

    it('opens its own school only: its list, and the messages about it', async () => {
      const other = await newList('verne');
      const head = await headOf('daudet');
      expect((await as(head).get('/api/session')).json()).toMatchObject({ headOfListSchoolIds: ['daudet'], isBureauMember: false });

      const lists = (await as(head).get(URL)).json<{ items: { id: string; school: { id: string } }[] }>();
      expect(lists.items.map(({ school }) => school.id)).toEqual(['daudet']);
      const [own] = lists.items;
      expect((await as(head).patch(`${URL}/${own?.id}`, { shown: 'HEAD_OF_LIST', contactEmails: ['Liste.Daudet@example.org'] })).json()).toMatchObject({
        contactEmails: ['liste.daudet@example.org'],
      });
      expect((await as(head).get(`${URL}/${other.id}`)).statusCode).toBe(404);
      expect((await as(head).patch(`${URL}/${other.id}`, { shown: 'FULL_LIST' })).statusCode).toBe(403);
      expect((await as(head).post(URL, { schoolId: 'daudet', firstYear: year + 1 })).statusCode).toBe(403);

      const { db } = context.app;
      const [mine, theirs] = await Promise.all([
        db.contactMessage.create({ data: { name: 'Parent', email: 'p@example.org', topic: 'SCHOOL', schoolId: 'daudet', subject: 'Daudet', message: 'Bonjour' } }),
        db.contactMessage.create({ data: { name: 'Parent', email: 'p@example.org', topic: 'SCHOOL', schoolId: 'verne', subject: 'Jules Verne', message: 'Bonjour' } }),
      ]);
      const inbox = (await as(head).get('/api/contact-messages')).json<{ items: { id: string }[]; toHandle: number }>();
      expect(inbox).toMatchObject({ items: [{ id: mine.id }], toHandle: 1 });
      expect((await as(head).get(`/api/contact-messages/${theirs.id}`)).statusCode).toBe(404);
      expect((await call(context, head, { method: 'POST', url: `/api/contact-messages/${theirs.id}/handle` })).statusCode).toBe(404);

      // Nothing else of management.
      expect((await as(head).get('/api/families')).statusCode).toBe(403);
      expect((await as(head).get('/api/memberships')).statusCode).toBe(403);
    });

    it('names the other candidates, but never a head: the bureau does', async () => {
      const head = await headOf('daudet');
      const [own] = (await as(head).get(URL)).json<{ items: { id: string }[] }>().items;
      await context.app.db.guardian.create({ data: { id: 'autre', firstName: 'Sacha', lastName: 'Autre' } });
      const candidates = `${URL}/${own?.id}/candidates`;

      const asHead = await as(head).post(candidates, { firstName: 'Sacha', lastName: 'Autre', role: 'HEAD_OF_LIST', guardianId: 'autre' });
      expect(asHead.statusCode).toBe(403);
      expect(asHead.json()).toMatchObject({ error: 'head_by_bureau' });

      const colistier = (await as(head).post(candidates, { firstName: 'Sacha', lastName: 'Autre', guardianId: 'autre' })).json<{ candidates: { id: string; firstName: string; role: string }[] }>();
      const sacha = colistier.candidates.find(({ firstName }) => firstName === 'Sacha');
      expect(sacha?.role).not.toBe('HEAD_OF_LIST');
      expect((await as(head).patch(`${candidates}/${sacha?.id}`, { role: 'HEAD_OF_LIST' })).statusCode).toBe(403);
      const alix = colistier.candidates.find(({ firstName }) => firstName === 'Alix');
      expect((await as(head).patch(`${candidates}/${alix?.id}`, { guardianId: 'autre' })).statusCode).toBe(403);

      expect((await as(bureau).patch(`${candidates}/${sacha?.id}`, { role: 'HEAD_OF_LIST' })).statusCode).toBe(200);
    });

    it('keeps no right from a list of last year', async () => {
      const head = await headOf('daudet', year - 1);
      expect((await as(head).get('/api/session')).json()).toMatchObject({ headOfListSchoolIds: [] });
      expect((await as(head).get(URL)).statusCode).toBe(403);
      expect((await as(head).get('/api/contact-messages')).statusCode).toBe(403);
    });
  });
});
