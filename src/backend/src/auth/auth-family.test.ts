import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear } from '../reference/school-years.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';
import { SITE_ORIGIN } from '../testing/test-app.js';

describe('a parent signing in', () => {
  let context: TestContext;

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    const year = await db.schoolYear.create({ data: { firstYear: currentFirstYear() } });
    const old = await db.schoolYear.create({ data: { firstYear: currentFirstYear() - 5 } });
    const joined = (schoolYearId: string) => ({ create: { schoolYearId, joinedAt: new Date(), status: 'VALIDATED' as const, paymentMeans: 'CARD' as const, origin: 'MANUAL' as const } });
    await db.family.create({
      data: {
        id: 'martin',
        name: 'Martin',
        memberships: joined(year.id),
        guardians: {
          create: [
            { id: 'camille', firstName: 'Camille', lastName: 'Martin', email: 'camille.martin@example.org', rank: 'FIRST' },
            { id: 'dominique', firstName: 'Dominique', lastName: 'Martin', email: 'dominique.martin@example.org', rank: 'SECOND' },
          ],
        },
      },
    });
    // Last joined five years ago: past its retention, about to go.
    await db.family.create({
      data: { name: 'Ancienne', memberships: joined(old.id), guardians: { create: { firstName: 'Lou', lastName: 'Ancienne', email: 'lou.ancienne@example.org', rank: 'FIRST' } } },
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const askLink = (email: string) =>
    context.app.inject({ method: 'POST', url: '/api/auth/sign-in/magic-link', headers: { origin: SITE_ORIGIN }, payload: { email } });

  it('gets an account at the first use of a link sent to the address of the record', async () => {
    expect(await context.app.db.user.count()).toBe(0);
    const cookie = await signIn(context, 'Camille.Martin@example.org');
    const [account] = await context.app.db.user.findMany();
    expect(account).toMatchObject({ name: 'Camille Martin', role: 'READER', origin: 'MEMBER_SIGN_IN', guardianId: 'camille' });
    expect((await call(context, cookie, { url: '/api/session' })).json()).toMatchObject({ familyId: 'martin', isBureauMember: false });
    expect(await context.app.db.auditLog.count({ where: { objectType: 'ACCOUNT', action: 'CREATE', authorType: 'SYSTEM' } })).toBe(1);

    // A parent opens their family, and nothing of the administration.
    expect((await call(context, cookie, { url: '/api/my-family' })).statusCode).toBe(200);
    for (const url of ['/api/families', '/api/memberships', '/api/contact-messages', '/api/accounts']) {
      expect((await call(context, cookie, { url })).statusCode, url).toBe(403);
    }
  });

  it('answers the same for an address unknown or past its retention, and creates nothing', async () => {
    const before = context.mailer.sent.length;
    const known = await askLink('dominique.martin@example.org');
    const unknown = await askLink('personne@example.org');
    const expired = await askLink('lou.ancienne@example.org');
    for (const answer of [unknown, expired]) {
      expect(answer.statusCode).toBe(known.statusCode);
      expect(answer.body).toBe(known.body);
    }
    expect(context.mailer.sent.slice(before).map(({ to }) => to)).toEqual(['dominique.martin@example.org']);
    // Asking creates nothing: an account comes with the first use of a link only.
    expect(await context.app.db.user.count()).toBe(0);
  });

  it('never gives a second account to a parent linked to one already', async () => {
    await insertAccount(context, 'camille-admin', 'EDITOR', { email: 'autre.adresse@example.org', guardian: { connect: { id: 'camille' } } });
    const before = context.mailer.sent.length;
    await askLink('camille.martin@example.org');
    expect(context.mailer.sent.length).toBe(before);
    expect(await context.app.db.user.count()).toBe(1);
  });
});
