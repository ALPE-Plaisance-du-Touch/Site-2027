import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { membershipFirstYear } from '../reference/school-years.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const BASE = '/api/helloasso';
const SLUG = 'adhesion-2026-2027';

type Body = { eventType?: string; data: Record<string, unknown> & { items?: Record<string, unknown>[] } };

const fixture = (name: string): Body =>
  JSON.parse(readFileSync(new URL(`../helloasso/fixtures/${name}.json`, import.meta.url), 'utf8')) as Body;

/** The new family's order, with its first item in another state. */
function orderIn(state: string): Body {
  const body = fixture('order-new-family');
  const [first] = body.data.items ?? [];
  if (first) first.state = state;
  return body;
}

describe('HelloAsso notifications', () => {
  let context: TestContext;
  let admin: string;
  let secret: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
    const { db } = context.app;
    await db.schoolYear.create({ data: { firstYear: membershipFirstYear(), feeCents: 1500, helloAssoFormSlug: SLUG } });
    await db.school.createMany({
      data: [
        { id: 'daudet', shortName: 'Daudet', fullName: 'École Alphonse Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance', helloAssoLabel: 'Alphonse Daudet' },
        { id: 'verne', shortName: 'Jules Verne', fullName: 'Collège Jules Verne', slug: 'verne', type: 'MIDDLE', town: 'Plaisance' },
      ],
    });
    const response = await call(context, admin, { method: 'POST', url: `${BASE}/secret` });
    secret = /notifications\/([\w-]+)$/.exec(response.json<{ url: string }>().url)?.[1] ?? '';
  });

  afterEach(async () => {
    await context.app.close();
  });

  /** As HelloAsso calls: no cookie, no origin. Waits for the processing that follows the answer. */
  async function notify(body: unknown, key = secret) {
    const response = await context.app.inject({ method: 'POST', url: `${BASE}/notifications/${key}`, payload: body as object });
    await context.app.background.idle();
    return response;
  }

  const notifications = () => context.app.db.helloAssoNotification.findMany({ orderBy: { receivedAt: 'asc' } });

  it('refuse an address without the right secret, and store nothing', async () => {
    expect((await notify(fixture('form'), 'wrong')).statusCode).toBe(401);
    expect((await notify(fixture('form'), '')).statusCode).toBe(401);
    expect(await context.app.db.helloAssoNotification.count()).toBe(0);

    // A new address replaces the old one at once.
    const old = secret;
    await call(context, admin, { method: 'POST', url: `${BASE}/secret` });
    expect((await notify(fixture('form'), old)).statusCode).toBe(401);
  });

  it('make a family of a new order, then validate it by its payment, a replay changing nothing', async () => {
    const answer = await notify(orderIn('Registered'));
    expect(answer.statusCode).toBe(200);
    const { db } = context.app;

    const family = await db.family.findFirstOrThrow({
      include: { guardians: { orderBy: { rank: 'asc' } }, children: { orderBy: { rank: 'asc' } }, memberships: true },
    });
    expect(family.name).toBe('Essai');
    expect(family.guardians.map(({ firstName, email, phone, rank }) => [firstName, email, phone, rank])).toEqual([
      ['Camille', 'camille.essai@example.org', '+33600001001', 'FIRST'],
      ['Dominique', 'dominique.essai@example.org', '+33600001002', 'SECOND'],
    ]);
    expect(family.children.map(({ schoolId, otherSchool }) => schoolId ?? otherSchool)).toEqual([
      'daudet',
      'verne',
      'Lycée Saint-Exupéry (Toulouse)',
    ]);
    expect(family.memberships).toMatchObject([
      { helloAssoRef: '70001', status: 'PENDING', paymentMeans: 'CARD', feeCents: 1500, donationCents: 500, origin: 'HELLOASSO', payerEmail: 'camille.essai@example.org' },
    ]);
    expect((await notifications())[0]).toMatchObject({ result: 'PROCESSED', eventType: 'Order' });

    await notify(fixture('payment-authorized'));
    await notify(orderIn('Registered'));
    expect(await db.family.count()).toBe(1);
    expect(await db.guardian.count()).toBe(2);
    expect(await db.child.count()).toBe(3);
    expect(await db.membership.findMany({ select: { status: true } })).toEqual([{ status: 'VALIDATED' }]);
  });

  it('apply a payment that arrives before its order', async () => {
    await notify(fixture('payment-authorized'));
    expect((await notifications())[0]?.result).toBe('PROCESSED');
    await notify(orderIn('Registered'));
    expect(await context.app.db.membership.findMany({ select: { status: true } })).toEqual([{ status: 'VALIDATED' }]);
  });

  it('give the same result when replayed, from the back-office', async () => {
    await notify(orderIn('Processed'));
    const [notification] = await notifications();
    for (let time = 0; time < 2; time += 1) {
      const replayed = await call(context, admin, { method: 'POST', url: `${BASE}/notifications/${notification?.id}/replay` });
      expect(replayed.json()).toMatchObject({ result: 'PROCESSED', memberships: [{ family: { name: 'Essai' } }] });
    }
    const { db } = context.app;
    expect([await db.family.count(), await db.guardian.count(), await db.child.count(), await db.membership.count()]).toEqual([1, 2, 3, 1]);
  });

  it('update at once the record of a payer known by their address, naming the field only', async () => {
    const { db } = context.app;
    const family = await db.family.create({
      data: { name: 'Essai', guardians: { create: { firstName: 'Camille', lastName: 'Essai', email: 'camille.essai@example.org', phone: '+33611111111', rank: 'FIRST' } } },
    });
    await notify(orderIn('Processed'));
    const camille = await db.guardian.findFirstOrThrow({ where: { familyId: family.id, rank: 'FIRST' } });
    expect(camille.phone).toBe('+33600001001');
    expect(await db.family.count()).toBe(1);
    const line = await db.auditLog.findFirstOrThrow({ where: { objectId: camille.id, action: 'UPDATE' } });
    expect(line.changes).toEqual([{ field: 'téléphone' }, { field: 'métier' }]);
    expect(JSON.stringify(line)).not.toContain('600001001');
    expect(await db.proposedChange.count()).toBe(0);
  });

  it('propose the differences of a family found by a phone only, to accept or refuse', async () => {
    const { db } = context.app;
    const family = await db.family.create({
      data: { name: 'Autre', guardians: { create: { firstName: 'Camille', lastName: 'Autre', email: 'ancienne@example.org', phone: '+33600001001', occupation: 'Pâtissière', rank: 'FIRST' } } },
    });
    await notify(orderIn('Processed'));
    const camille = await db.guardian.findFirstOrThrow({ where: { familyId: family.id, rank: 'FIRST' } });
    // Nothing filled is changed, and the address is never replaced.
    expect(camille).toMatchObject({ lastName: 'Autre', email: 'ancienne@example.org', occupation: 'Pâtissière' });

    const listed = await call(context, admin, { url: '/api/proposed-changes' });
    const changes = listed.json<{ items: { id: string; field: string; currentValue: string; proposedValue: string }[] }>().items;
    expect(changes.map(({ field, currentValue, proposedValue }) => [field, currentValue, proposedValue]).sort()).toEqual([
      ['lastName', 'Autre', 'Essai'],
      ['occupation', 'Pâtissière', 'Boulangère'],
    ]);

    // The same order again proposes nothing more.
    await notify(orderIn('Processed'));
    expect(await db.proposedChange.count()).toBe(2);

    const lastName = changes.find(({ field }) => field === 'lastName');
    const occupation = changes.find(({ field }) => field === 'occupation');
    const accepted = await call(context, admin, { method: 'POST', url: `/api/proposed-changes/${lastName?.id}/accept` });
    expect(accepted.json()).toMatchObject({ state: 'ACCEPTED', decidedBy: { id: 'admin' } });
    await call(context, admin, { method: 'POST', url: `/api/proposed-changes/${occupation?.id}/refuse` });
    expect(await db.guardian.findUniqueOrThrow({ where: { id: camille.id } })).toMatchObject({ lastName: 'Essai', occupation: 'Pâtissière' });
    const again = await call(context, admin, { method: 'POST', url: `/api/proposed-changes/${occupation?.id}/accept` });
    expect(again.json()).toMatchObject({ error: 'already_decided' });

    const decisions = await db.auditLog.findMany({ where: { objectType: 'PROPOSED_CHANGE', action: 'UPDATE' } });
    expect(decisions).toHaveLength(2);
  });

  it('archive and ignore what is not a membership order', async () => {
    await notify(fixture('form'));
    await notify(fixture('order-other-form'));
    await notify({ eventType: 'Organization', data: {} });
    expect((await notifications()).map(({ result }) => result)).toEqual(['IGNORED', 'IGNORED', 'IGNORED']);
    expect(await context.app.db.family.count()).toBe(0);
  });

  it('archive an order it cannot read as an error, mailed to the administrators by its identifier only', async () => {
    const before = context.mailer.sent.length;
    const broken = orderIn('Processed');
    delete broken.data.date;
    expect((await notify(broken)).statusCode).toBe(200);
    const [notification] = await notifications();
    expect(notification).toMatchObject({ result: 'ERROR' });
    const mails = context.mailer.sent.slice(before);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual(['admin@example.org']);
    expect(mails[0]?.text).toContain(`/admin/helloasso/${notification?.id}`);
    expect(mails[0]?.text).not.toContain('Essai');

    const listed = await call(context, admin, { url: `${BASE}/notifications`, query: { result: 'ERROR' } });
    expect(listed.json()).toMatchObject({ total: 1 });
  });
});
