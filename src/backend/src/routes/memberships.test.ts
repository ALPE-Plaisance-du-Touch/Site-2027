import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear, membershipFirstYear } from '../reference/school-years.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertMandateHolder,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const URL = '/api/memberships';

interface Membership {
  id: string;
  status: string;
  paymentReceivedAt: string | null;
  paymentReceivedBy: { id: string; name: string } | null;
  isDouble: boolean;
  feeCents: number;
  origin: string;
  family: { id: string };
}

interface Listed {
  items: Membership[];
  total: number;
}

describe('memberships', () => {
  let context: TestContext;
  let treasurer: string;
  const year = membershipFirstYear();

  beforeEach(async () => {
    context = await startEmpty();
    await insertMandateHolder(context, 'tresorier', { function: 'TREASURER', body: 'BUREAU' });
    treasurer = await signIn(context, 'tresorier@example.org');
    await context.app.db.schoolYear.upsert({
      where: { firstYear: year },
      create: { firstYear: year, feeCents: 1500 },
      update: { feeCents: 1500 },
    });
    await context.app.db.schoolYear.create({ data: { firstYear: year - 1, feeCents: 1200 } });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const as = (cookie: string) => ({
    get: (url: string, query: Record<string, string> = {}) => call(context, cookie, { url, query }),
    post: (url: string, payload?: object) => call(context, cookie, { method: 'POST', url, ...(payload && { payload }) }),
    patch: (url: string, payload: object) => call(context, cookie, { method: 'PATCH', url, payload }),
    delete: (url: string) => call(context, cookie, { method: 'DELETE', url }),
  });

  async function newFamily(name = 'Martin', otherSchool?: string): Promise<string> {
    const family = await context.app.db.family.create({
      data: {
        name,
        guardians: { create: { firstName: 'Camille', lastName: name, email: `camille@${name.toLowerCase()}.example`, rank: 'FIRST' } },
        ...(otherSchool && { children: { create: { rank: 1, otherSchool } } }),
      },
    });
    return family.id;
  }

  async function join(familyId: string, payload: object = {}): Promise<Membership> {
    const response = await as(treasurer).post(URL, { familyId, firstYear: year, paymentMeans: 'CARD', ...payload });
    expect(response.statusCode, response.body).toBe(201);
    return response.json<Membership>();
  }

  it('wait for a cheque until the treasury marks it received, which names who did it', async () => {
    const familyId = await newFamily();
    const cheque = await join(familyId, { paymentMeans: 'CHEQUE', comment: 'Chèque n° CHEQUE-PRIVE' });
    expect(cheque).toMatchObject({ status: 'PENDING', paymentReceivedAt: null, feeCents: 1500, origin: 'MANUAL' });

    const toReceive = await as(treasurer).get(URL, { filter: 'to-receive' });
    expect(toReceive.json<Listed>().items.map(({ id }) => id)).toEqual([cheque.id]);
    expect((await as(treasurer).get(`${URL}/summary`)).json()).toMatchObject({ firstYear: year, pending: 1, toReceive: 1, validated: 0 });

    const received = await as(treasurer).post(`${URL}/${cheque.id}/payment-received`);
    expect(received.statusCode).toBe(200);
    expect(received.json<Membership>()).toMatchObject({
      status: 'VALIDATED',
      paymentReceivedBy: { id: 'tresorier', name: 'Personne tresorier' },
    });
    expect(received.json<Membership>().paymentReceivedAt).not.toBeNull();
    expect((await as(treasurer).get(URL, { filter: 'to-receive' })).json<Listed>().total).toBe(0);

    const again = await as(treasurer).post(`${URL}/${cheque.id}/payment-received`);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: 'already_received' });

    // The log names who marked it, and which fields changed, never the comment.
    const lines = await context.app.db.auditLog.findMany({ where: { objectId: cheque.id }, orderBy: { createdAt: 'asc' } });
    expect(lines.map(({ action, authorId }) => [action, authorId])).toEqual([
      ['CREATE', 'tresorier'],
      ['UPDATE', 'tresorier'],
    ]);
    expect(lines[1]?.changes).toEqual([{ field: 'règlement reçu' }, { field: 'statut' }]);
    expect(JSON.stringify(lines)).not.toContain('CHEQUE-PRIVE');
  });

  it('validate a card payment, or cash already in hand, at once', async () => {
    const familyId = await newFamily();
    const card = await join(familyId);
    expect(card).toMatchObject({ status: 'VALIDATED', paymentReceivedBy: null });
    const marked = await as(treasurer).post(`${URL}/${card.id}/payment-received`);
    expect(marked.json()).toMatchObject({ error: 'paid_online' });

    const cash = await join(await newFamily('Roux'), { paymentMeans: 'CASH', paymentReceived: true });
    expect(cash).toMatchObject({ status: 'VALIDATED', paymentReceivedBy: { id: 'tresorier' } });
  });

  it('refuse to validate a cheque that was not received', async () => {
    const cheque = await join(await newFamily(), { paymentMeans: 'CHEQUE' });
    const response = await as(treasurer).patch(`${URL}/${cheque.id}`, { status: 'VALIDATED' });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: 'payment_not_received' });
  });

  it('show a double, and mail the active administrators once, naming nobody', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    await insertAccount(context, 'ancien', 'ADMIN', { disabledAt: new Date() });
    await insertAccount(context, 'redac', 'EDITOR');
    const familyId = await newFamily('Bernard');
    const first = await join(familyId);
    const before = context.mailer.sent.length;

    const second = await join(familyId, { paymentMeans: 'CHEQUE' });
    expect(second.isDouble).toBe(true);
    const doubles = (await as(treasurer).get(URL, { filter: 'doubles' })).json<Listed>();
    expect(doubles.items.map(({ id }) => id).sort()).toEqual([first.id, second.id].sort());
    expect((await as(treasurer).get(`${URL}/summary`)).json()).toMatchObject({ doubles: 1 });

    const mails = context.mailer.sent.slice(before);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual(['admin@example.org']);
    expect(mails[0]?.text).toContain(`/admin/familles/${familyId}`);
    expect(mails[0]?.text).not.toContain('Bernard');
    expect(mails[0]?.text).not.toContain('Camille');

    // A third one, then the end of the double: no more e-mail.
    const third = await join(familyId);
    await as(treasurer).patch(`${URL}/${third.id}`, { status: 'CANCELLED' });
    await as(treasurer).patch(`${URL}/${second.id}`, { status: 'REFUNDED' });
    expect(context.mailer.sent.slice(before)).toHaveLength(1);
    expect((await as(treasurer).get(`${URL}/${first.id}`)).json<Membership>().isDouble).toBe(false);
  });

  it('list the families of the year with a school typed by hand', async () => {
    const other = await newFamily('Noa', 'École Saint-Exupéry');
    await join(other);
    await join(await newFamily('Roux'));
    const listed = (await as(treasurer).get(URL, { filter: 'other-schools' })).json<Listed>();
    expect(listed.items.map(({ family }) => family.id)).toEqual([other]);
    expect((await as(treasurer).get(`${URL}/summary`)).json()).toMatchObject({ otherSchools: 1, validated: 2 });
  });

  it('show the history and the quality on the family record', async () => {
    const familyId = await newFamily();
    const lastYear = await context.app.db.schoolYear.findUniqueOrThrow({ where: { firstYear: year - 1 } });
    await context.app.db.membership.create({
      data: { familyId, schoolYearId: lastYear.id, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', origin: 'HELLOASSO', helloAssoRef: 'item-1' },
    });
    await join(familyId);
    const record = (await as(treasurer).get(`/api/families/${familyId}`)).json<{
      memberships: { firstYear: number; origin: string }[];
      quality: string;
      path: string;
    }>();
    expect(record.memberships.map(({ firstYear }) => firstYear)).toEqual([year, year - 1]);
    expect(record).toMatchObject({ quality: 'MEMBER', path: 'REJOINED' });
  });

  it('remind the families of last year that have not rejoined, a cheque waiting counting as joined', async () => {
    const lastYear = await context.app.db.schoolYear.findUniqueOrThrow({ where: { firstYear: year - 1 } });
    const joinedLastYear = async (name: string) => {
      const familyId = await newFamily(name);
      await context.app.db.membership.create({
        data: { familyId, schoolYearId: lastYear.id, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', origin: 'MANUAL' },
      });
      return familyId;
    };
    const gone = await joinedLastYear('Bernard');
    const back = await joinedLastYear('Roux');
    const waiting = await joinedLastYear('Noa');
    await join(back);
    await join(waiting, { paymentMeans: 'CHEQUE' });

    const response = await as(treasurer).get(`${URL}/reminders`);
    const body = response.json<{ items: { id: string; guardians: { email: string }[] }[]; period: string }>();
    expect(body.items.map(({ id }) => id)).toEqual([gone]);
    expect(body.items[0]?.guardians[0]?.email).toBe('camille@bernard.example');
    expect(['TO_RENEW', 'NOT_REJOINED']).toContain(body.period);
  });

  it('keep a family that joined, and delete only a membership typed by hand', async () => {
    const familyId = await newFamily();
    const typed = await join(familyId);
    const refused = await as(treasurer).delete(`/api/families/${familyId}`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'has_memberships' });

    const year0 = await context.app.db.schoolYear.findUniqueOrThrow({ where: { firstYear: year } });
    const online = await context.app.db.membership.create({
      data: { familyId, schoolYearId: year0.id, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', origin: 'HELLOASSO', helloAssoRef: 'item-2', doubleMailedAt: new Date() },
    });
    expect((await as(treasurer).delete(`${URL}/${online.id}`)).json()).toMatchObject({ error: 'not_manual' });
    expect((await as(treasurer).delete(`${URL}/${typed.id}`)).statusCode).toBe(204);
  });

  it('refuse a year that does not exist, and a family unknown', async () => {
    const familyId = await newFamily();
    const noYear = await as(treasurer).post(URL, { familyId, firstYear: year + 5, paymentMeans: 'CARD' });
    expect(noYear.json()).toMatchObject({ error: 'unknown_year' });
    const noFamily = await as(treasurer).post(URL, { familyId: 'nobody', firstYear: year, paymentMeans: 'CARD' });
    expect(noFamily.json()).toMatchObject({ error: 'unknown_family' });
  });

  it('are closed to the treasurer of last year, and open to a token with the management scope', async () => {
    await insertMandateHolder(context, 'ancien', { function: 'TREASURER', body: 'BUREAU' }, currentFirstYear() - 1);
    const former = await signIn(context, 'ancien@example.org');
    expect((await as(former).get(URL)).statusCode).toBe(403);

    const cheque = await join(await newFamily(), { paymentMeans: 'CHEQUE' });
    await insertAccount(context, 'admin', 'ADMIN');
    const { token } = await createToken(context, await signIn(context, 'admin@example.org'), ['management:write']);
    const marked = await callWithToken(context, token, { method: 'POST', url: `${URL}/${cheque.id}/payment-received` });
    expect(marked.statusCode).toBe(200);
    // The owner of the token is named.
    expect(marked.json<Membership>().paymentReceivedBy).toMatchObject({ id: 'admin' });
  });

  describe('brought by a migration', () => {
    let migration: string;

    beforeEach(async () => {
      await insertAccount(context, 'admin', 'ADMIN');
      const admin = await signIn(context, 'admin@example.org');
      ({ token: migration } = await createToken(context, admin, ['management:write', 'management:read', 'import:write']));
      await context.app.db.schoolYear.create({ data: { firstYear: 2021, feeCents: 1000 } });
    });

    const bring = (payload: object) =>
      callWithToken(context, migration, { method: 'POST', url: URL, payload: { firstYear: 2021, paymentMeans: 'CARD', ...payload } });

    it('keep their origin, reference, status and payment date, and mail nobody', async () => {
      await insertAccount(context, 'second-admin', 'ADMIN');
      const familyId = await newFamily('Durand');
      const before = context.mailer.sent.length;

      const paid = await bring({ familyId, origin: 'HELLOASSO', helloAssoRef: 'HA-2021-1', joinedAt: '2021-09-10T10:00:00.000Z' });
      expect(paid.statusCode, paid.body).toBe(201);
      expect(paid.json()).toMatchObject({ origin: 'HELLOASSO', helloAssoRef: 'HA-2021-1', status: 'VALIDATED', firstYear: 2021 });

      const cancelled = await bring({ familyId, origin: 'HELLOASSO', helloAssoRef: 'HA-2021-2', status: 'CANCELLED' });
      expect(cancelled.json()).toMatchObject({ status: 'CANCELLED' });

      const cheque = await bring({ familyId, paymentMeans: 'CHEQUE', origin: 'WORDPRESS', paymentReceivedAt: '2021-10-02T00:00:00.000Z' });
      expect(cheque.json()).toMatchObject({
        status: 'VALIDATED',
        origin: 'WORDPRESS',
        paymentReceivedAt: '2021-10-02T00:00:00.000Z',
        paymentReceivedBy: null,
        isDouble: true,
      });

      expect(context.mailer.sent.slice(before)).toEqual([]);
      const doubles = await callWithToken(context, migration, { url: `${URL}/summary`, query: { year: '2021' } });
      expect(doubles.json()).toMatchObject({ doubles: 1 });
      // As the reconciliation looks it up.
      expect(await context.app.db.membership.findUnique({ where: { helloAssoRef: 'HA-2021-1' }, select: { id: true } })).toEqual({
        id: paid.json<Membership>().id,
      });
      const line = await context.app.db.auditLog.findFirst({ where: { objectId: paid.json<Membership>().id } });
      expect(line).toMatchObject({ authorType: 'TOKEN', summary: 'Adhésion reprise de l’ancien outil' });
    });

    it('refuse a HelloAsso reference already held', async () => {
      const familyId = await newFamily('Petit');
      expect((await bring({ familyId, helloAssoRef: 'HA-1' })).statusCode).toBe(201);
      const again = await bring({ familyId, helloAssoRef: 'HA-1' });
      expect([again.statusCode, again.json().error]).toEqual([409, 'helloasso_ref_taken']);
    });

    it('go back to 1987, as the school years', async () => {
      await context.app.db.schoolYear.create({ data: { firstYear: 1987 } });
      const familyId = await newFamily('Ancien');
      expect((await bring({ familyId, firstYear: 1987 })).statusCode).toBe(201);
      expect((await bring({ familyId, firstYear: 1986 })).statusCode).toBe(400);
    });

    it('refuse the history to any other caller', async () => {
      const familyId = await newFamily('Leroy');
      await insertAccount(context, 'admin2', 'ADMIN');
      const admin = await signIn(context, 'admin2@example.org');
      const { token: manager } = await createToken(context, admin, ['management:write']);
      const history = { familyId, firstYear: 2021, paymentMeans: 'CARD', helloAssoRef: 'HA-9' };

      const outcomes = [
        await callWithToken(context, manager, { method: 'POST', url: URL, payload: history }),
        await as(treasurer).post(URL, history),
        await as(admin).post(URL, { ...history, status: 'CANCELLED', helloAssoRef: undefined }),
      ].map((response) => [response.statusCode, response.json().error]);
      expect(outcomes).toEqual([
        [403, 'import_only'],
        [403, 'import_only'],
        [403, 'import_only'],
      ]);
      expect(await context.app.db.membership.count()).toBe(0);
    });
  });
});
