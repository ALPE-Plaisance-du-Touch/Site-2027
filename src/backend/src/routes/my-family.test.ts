import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { membershipFirstYear } from '../reference/school-years.js';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/my-family';

interface MyFamily {
  membership: { quality: string; state: string };
  guardians: { id: string; phone: string | null; isLinkedToAccount: boolean }[];
  children: { id: string; school: { id: string } | null; level: string | null }[];
  membersChannelUrl: string | null;
  keptUntil: string;
}

describe('« Ma famille »', () => {
  let context: TestContext;
  let parent: string;
  const year = membershipFirstYear();

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    const schoolYear = await db.schoolYear.create({ data: { firstYear: year } });
    await db.school.createMany({
      data: [
        { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' },
        { id: 'verne', shortName: 'Jules Verne', fullName: 'Collège Jules Verne', slug: 'verne', type: 'MIDDLE', town: 'Plaisance' },
      ],
    });
    await db.family.create({
      data: {
        id: 'martin',
        name: 'Martin',
        notes: 'Note interne',
        memberships: { create: { schoolYearId: schoolYear.id, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', feeCents: 1500, donationCents: 700, origin: 'MANUAL' } },
        children: { create: { id: 'enfant', rank: 1, schoolId: 'daudet', level: 'CM2' } },
        guardians: {
          create: [
            { id: 'camille', firstName: 'Camille', lastName: 'Martin', email: 'camille.martin@example.org', phone: '+33600000201', rank: 'FIRST' },
            { id: 'dominique', firstName: 'Dominique', lastName: 'Martin', email: 'dominique.martin@example.org', rank: 'SECOND' },
          ],
        },
      },
    });
    await db.family.create({
      data: { id: 'roux', name: 'Roux', children: { create: { id: 'autre-enfant', rank: 1, schoolId: 'daudet' } }, guardians: { create: { id: 'jo', firstName: 'Jo', lastName: 'Roux', rank: 'FIRST' } } },
    });
    await db.settings.create({ data: { membersChannelUrl: 'https://chat.whatsapp.com/essai' } });
    parent = await signIn(context, 'camille.martin@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const read = async () => (await call(context, parent, { url: URL })).json<MyFamily>();
  const patch = (url: string, payload: object) => call(context, parent, { method: 'PATCH', url, payload });

  it('shows the family, its state and the members’ group, never an amount nor a note', async () => {
    const response = await call(context, parent, { url: URL });
    const family = response.json<MyFamily>();
    expect(family).toMatchObject({
      membership: { quality: 'MEMBER', state: 'VALIDATED' },
      membersChannelUrl: 'https://chat.whatsapp.com/essai',
      keptUntil: `${year + 4}-08-31`,
    });
    expect(family.guardians.map(({ id, isLinkedToAccount }) => [id, isLinkedToAccount])).toEqual([['camille', true], ['dominique', false]]);
    expect(response.body).not.toMatch(/1500|700|Cents|Note interne/);
  });

  it('applies a parent’s changes at once, logging the fields without their values', async () => {
    expect((await patch(`${URL}/guardians/camille`, { phone: '06 00 00 02 99' })).statusCode).toBe(200);
    expect((await patch(`${URL}/children/enfant`, { schoolId: 'verne', level: 'SIXIEME' })).statusCode).toBe(200);
    const family = await read();
    expect(family.guardians[0]?.phone).toBe('+33600000299');
    expect(family.children).toMatchObject([{ school: { id: 'verne' }, level: 'SIXIEME' }]);

    const lines = await context.app.db.auditLog.findMany({ where: { authorId: { not: null }, action: 'UPDATE' }, orderBy: { createdAt: 'asc' } });
    expect(lines.map(({ changes }) => changes)).toEqual([[{ field: 'téléphone' }], [{ field: 'établissement' }, { field: 'niveau' }]]);
    expect(JSON.stringify(lines)).not.toMatch(/600000299|verne/);
  });

  it('keeps a parent to their own family, and an address that signs in as it is', async () => {
    expect((await patch(`${URL}/guardians/jo`, { phone: '0600000300' })).statusCode).toBe(404);
    expect((await patch(`${URL}/children/autre-enfant`, { level: 'CP' })).statusCode).toBe(404);
    expect((await call(context, parent, { method: 'DELETE', url: `${URL}/children/autre-enfant` })).statusCode).toBe(404);
    expect((await patch(`${URL}/guardians/camille`, { email: 'nouvelle@example.org' })).json()).toMatchObject({ error: 'signs_in' });
    expect((await patch(`${URL}/guardians/dominique`, { email: 'Dominique.Nouvelle@example.org' })).statusCode).toBe(200);
    expect((await call(context, parent, { method: 'POST', url: `${URL}/guardians`, payload: { firstName: 'Alex', lastName: 'Martin' } })).json()).toMatchObject({ error: 'family_full' });
  });

  it('never lets an address typed for parent 2 take another family’s parent', async () => {
    const { db } = context.app;
    await db.guardian.update({ where: { id: 'jo' }, data: { email: 'jo.roux@example.org' } });
    expect((await patch(`${URL}/guardians/dominique`, { email: 'Jo.Roux@example.org' })).statusCode).toBe(200);

    await signIn(context, 'jo.roux@example.org');
    const account = await db.user.findUnique({ where: { email: 'jo.roux@example.org' }, select: { guardianId: true } });
    expect(account?.guardianId).toBe('jo');
  });

  it('links an address typed for parent 2 at its owner’s first sign-in, which confirms it', async () => {
    const { db } = context.app;
    expect((await patch(`${URL}/guardians/dominique`, { email: 'dominique.nouvelle@example.org' })).statusCode).toBe(200);
    expect(await db.guardian.findUnique({ where: { id: 'dominique' }, select: { emailUnverified: true } })).toEqual({ emailUnverified: true });

    await signIn(context, 'dominique.nouvelle@example.org');
    const account = await db.user.findUnique({ where: { email: 'dominique.nouvelle@example.org' }, select: { guardianId: true } });
    expect(account?.guardianId).toBe('dominique');
    expect(await db.guardian.findUnique({ where: { id: 'dominique' }, select: { emailUnverified: true } })).toEqual({ emailUnverified: false });
  });

  it('invites the other parent by a sign-in link', async () => {
    const before = context.mailer.sent.length;
    expect((await call(context, parent, { method: 'POST', url: `${URL}/guardians/dominique/invite` })).statusCode).toBe(202);
    expect(context.mailer.sent.slice(before).map(({ to }) => to)).toEqual(['dominique.martin@example.org']);
    expect((await call(context, parent, { method: 'POST', url: `${URL}/guardians/camille/invite` })).json()).toMatchObject({ error: 'self' });
  });

  it('invites the same address five times a quarter of an hour, no more', async () => {
    const invite = () => call(context, parent, { method: 'POST', url: `${URL}/guardians/dominique/invite` });
    for (let i = 0; i < 5; i++) expect((await invite()).statusCode).toBe(202);
    const before = context.mailer.sent.length;
    const refused = await invite();
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ error: 'too_many_requests' });
    expect(context.mailer.sent.length).toBe(before);
  });

  it('hides the members’ group from a family that is not a member', async () => {
    await context.app.db.membership.deleteMany();
    expect(await read()).toMatchObject({ membership: { quality: 'NON_MEMBER', state: 'NONE' }, membersChannelUrl: null });
  });

  it('is closed to an account without a family', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    expect((await call(context, admin, { url: URL })).statusCode).toBe(403);
  });
});
