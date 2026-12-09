import { setTimeout as wait } from 'node:timers/promises';
import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bureauInForce } from '../reference/in-force.js';
import { currentFirstYear } from '../reference/school-years.js';
import {
  call,
  callWithToken,
  createToken,
  insertAccount,
  insertBureauMember,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';

const MEMBER = 'membre';
const COLLEAGUE = 'collegue';

describe('the right derived from the bureau', () => {
  let context: TestContext;
  let admin: string;
  let member: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
    await insertBureauMember(context, MEMBER);
    member = await signIn(context, `${MEMBER}@example.org`);
  });

  afterEach(async () => {
    await context.app.close();
  });

  const asAdmin = (request: InjectOptions) => call(context, admin, request);
  const asMember = (request: InjectOptions) => call(context, member, request);
  /** What the same cookie opens now. */
  const canManage = async () => {
    const { statusCode } = await asMember({ url: '/api/guardians' });
    const { isBureauMember, guardianId } = (await asMember({ url: '/api/session' })).json();
    expect(isBureauMember).toBe(statusCode === 200);
    // The screens need it to warn someone who is about to end their own mandate.
    if (isBureauMember) expect(guardianId).toBe(MEMBER);
    return isBureauMember as boolean;
  };
  const linkTo = (guardianId: string | null, account = MEMBER) =>
    asAdmin({ method: 'PATCH', url: `/api/accounts/${account}`, payload: { guardianId } });

  it('lets a reader manage mandates and years, under their own name', async () => {
    const guardian = await asMember({
      method: 'POST',
      url: '/api/guardians',
      payload: { firstName: 'Lou', lastName: 'Exemple' },
    });
    const mandate = await asMember({
      method: 'POST',
      url: '/api/mandates',
      payload: {
        schoolYearId: 'current-year',
        guardianId: guardian.json().id,
        function: 'TREASURER',
        body: 'BUREAU',
      },
    });
    const fee = await asMember({
      method: 'PATCH',
      url: '/api/school-years/current-year',
      payload: { feeCents: 1000 },
    });

    expect([guardian, mandate, fee].map(({ statusCode }) => statusCode)).toEqual([201, 201, 200]);
    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: { not: 'ACCOUNT' } },
    });
    expect(lines.map(({ authorId }) => authorId)).toEqual([MEMBER, MEMBER, MEMBER]);
  });

  it('stops with the next request once the mandate has ended', async () => {
    expect(await canManage()).toBe(true);

    await asMember({ method: 'POST', url: `/api/mandates/${MEMBER}/end` });

    expect(await canManage()).toBe(false);
  });

  it('follows the link between the account and the person', async () => {
    await linkTo(null);
    expect(await canManage()).toBe(false);

    await linkTo(MEMBER);
    expect(await canManage()).toBe(true);

    await asAdmin({ method: 'DELETE', url: `/api/guardians/${MEMBER}` });
    expect(await canManage()).toBe(false);
  });

  it.each([
    ['the board', { body: 'BOARD' as const }, 0],
    ['last year', {}, -1],
    ['next year', {}, 1],
  ])('does not come from a mandate of %s', async (_name, fields, yearsLater) => {
    const { db } = context.app;
    const year = await db.schoolYear.upsert({
      where: { firstYear: currentFirstYear() + yearsLater },
      create: { firstYear: currentFirstYear() + yearsLater },
      update: {},
    });
    await db.mandate.update({
      where: { id: MEMBER },
      data: { ...fields, schoolYearId: year.id },
    });

    expect(await canManage()).toBe(false);
  });

  it('passes from one team to the next at midnight in Paris on 1 September', async () => {
    const { db } = context.app;
    await db.mandate.deleteMany();
    for (const firstYear of [2040, 2041]) {
      await db.schoolYear.create({
        data: {
          firstYear,
          mandates: {
            create: { id: `${firstYear}`, function: 'PRESIDENT', body: 'BUREAU', position: 1 },
          },
        },
      });
    }
    const inForceAt = async (moment: string) =>
      (await db.mandate.findMany({ where: bureauInForce(new Date(moment)) })).map(({ id }) => id);

    expect(await inForceAt('2041-08-31T21:59:59Z')).toEqual(['2040']);
    expect(await inForceAt('2041-08-31T22:00:00Z')).toEqual(['2041']);
    expect(await inForceAt('2042-08-31T22:00:00Z')).toEqual([]);
  });

  it('is checked again when a write had to wait its turn', async () => {
    const { db } = context.app;
    const isWaiting = async () => {
      const [row] = await db.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) FROM pg_locks
        WHERE locktype = 'advisory' AND NOT granted
          AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
      return Number(row?.count) > 0;
    };

    const request = await db.$transaction(async (tx) => {
      // The lock of every write on mandates, held as if another request were being handled.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${2027_03}::bigint)`;
      const pending = asMember({
        method: 'POST',
        url: '/api/guardians',
        payload: { firstName: 'Lou', lastName: 'Exemple' },
      });
      // Sent now, so that it passes the access rule while the mandate is still in force.
      const response = pending.then((answer) => answer);
      while (!(await isWaiting())) await wait(10);
      await tx.mandate.update({ where: { id: MEMBER }, data: { endedAt: new Date() } });
      return { response };
    });

    expect((await request.response).statusCode).toBe(403);
    expect(await db.guardian.count()).toBe(1);
  });

  it('never reaches a person linked to an account', async () => {
    await insertBureauMember(context, COLLEAGUE);
    const url = `/api/guardians/${COLLEAGUE}`;
    const rename = { method: 'PATCH', url, payload: { firstName: 'Autre' } } as const;
    const remove = { method: 'DELETE', url } as const;

    for (const request of [rename, remove]) {
      const refused = await asMember(request);
      expect([refused.statusCode, refused.json().error]).toEqual([403, 'linked_to_account']);
    }
    expect((await asMember({ url })).json()).toMatchObject({
      firstName: 'Personne',
      isLinkedToAccount: true,
    });
    expect((await asAdmin(rename)).statusCode).toBe(200);

    await linkTo(null, COLLEAGUE);
    expect((await asMember(rename)).statusCode).toBe(200);
    expect((await asMember(remove)).statusCode).toBe(204);
  });

  it('cannot be handed over by anyone but an administrator', async () => {
    await insertAccount(context, 'editor', 'EDITOR');
    const editor = await signIn(context, 'editor@example.org');
    const link = {
      method: 'PATCH',
      url: '/api/accounts/editor',
      payload: { guardianId: MEMBER },
    } as const;

    expect((await asMember(link)).statusCode).toBe(403);
    expect((await call(context, editor, link)).statusCode).toBe(403);
    const taken = await asAdmin(link);
    expect([taken.statusCode, taken.json().error]).toEqual([409, 'guardian_taken']);
    const unknown = await linkTo('nobody');
    expect([unknown.statusCode, unknown.json().error]).toEqual([409, 'unknown_reference']);
    expect(await canManage()).toBe(true);
  });

  it('limits the tokens of a former administrator to what the person may still do', async () => {
    await context.app.db.user.update({ where: { id: MEMBER }, data: { role: 'ADMIN' } });
    const { token } = await createToken(context, member, ['reference:read', 'accounts:read']);
    await context.app.db.user.update({ where: { id: MEMBER }, data: { role: 'READER' } });
    const status = async (url: string) =>
      (await callWithToken(context, token, { url })).statusCode;

    expect([await status('/api/school-years'), await status('/api/accounts')]).toEqual([200, 403]);
    await asAdmin({ method: 'POST', url: `/api/mandates/${MEMBER}/end` });
    expect(await status('/api/school-years')).toBe(403);
  });

  it('leaves a line on the account, by identifier only', async () => {
    await linkTo(null);
    await linkTo(MEMBER);
    await asAdmin({ method: 'DELETE', url: `/api/guardians/${MEMBER}` });

    const lines = await context.app.db.auditLog.findMany({
      where: { objectType: 'ACCOUNT', action: 'UPDATE' },
      orderBy: { id: 'asc' },
    });

    expect(lines.map(({ objectId, summary, changes }) => [objectId, summary, changes])).toEqual([
      [
        MEMBER,
        'Compte modifié : délié de sa personne',
        [{ field: 'guardianId', from: MEMBER, to: null }],
      ],
      [
        MEMBER,
        'Compte modifié : lié à une personne',
        [{ field: 'guardianId', from: null, to: MEMBER }],
      ],
      [
        MEMBER,
        'Compte délié d’une personne supprimée',
        [{ field: 'guardianId', from: MEMBER, to: null }],
      ],
    ]);
  });

  it('gives tokens that read accounts the identifier of the person, never the name', async () => {
    const { token } = await createToken(context, admin, ['accounts:read']);
    const response = await callWithToken(context, token, { url: `/api/accounts/${MEMBER}` });

    expect(response.json().guardianId).toBe(MEMBER);
    expect(Object.keys(response.json())).not.toContain('guardian');
  });

  it('is part of what a person can ask about their data', async () => {
    const exported = (await asAdmin({ url: `/api/accounts/${MEMBER}/export` })).json();

    expect(exported.guardian).toMatchObject({
      id: MEMBER,
      lastName: MEMBER,
      mandates: [{ function: 'SECRETARY', body: 'BUREAU' }],
    });
  });
});
