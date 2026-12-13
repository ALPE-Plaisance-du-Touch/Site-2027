import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear } from '../reference/school-years.js';
import { call, callWithToken, createToken, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/channels';
const GROUP = '120363000000000001@g.us';

describe('the messaging channels API', () => {
  let context: TestContext;
  let token: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    token = (await createToken(context, admin, ['channels:read', 'channels:write'])).token;

    const { db } = context.app;
    const year = await db.schoolYear.create({ data: { firstYear: currentFirstYear() } });
    const joined = { create: { schoolYearId: year.id, joinedAt: new Date(), status: 'VALIDATED' as const, paymentMeans: 'CARD' as const, origin: 'MANUAL' as const } };
    // A member family whose two parents share a phone, and a family that did not join.
    await db.family.create({
      data: {
        name: 'Martin',
        memberships: joined,
        guardians: {
          create: [
            { id: 'camille', firstName: 'Camille', lastName: 'Martin', email: 'camille@example.org', phone: '+33600000101', rank: 'FIRST' },
            { id: 'dominique', firstName: 'Dominique', lastName: 'Martin', phone: '+33600000101', rank: 'SECOND' },
          ],
        },
      },
    });
    await db.family.create({ data: { name: 'Roux', guardians: { create: { id: 'jo', firstName: 'Jo', lastName: 'Roux', phone: '+33600000102', rank: 'FIRST' } } } });
    await db.guardian.create({
      data: { id: 'sam', firstName: 'Sam', lastName: 'Bureau', phone: '+33600000103', mandates: { create: { schoolYearId: year.id, function: 'SECRETARY', body: 'BUREAU', position: 1 } } },
    });
    await db.school.create({ data: { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' } });
    await db.guardian.create({ data: { id: 'alix', firstName: 'Alix', lastName: 'Liste', phone: '+33600000104' } });
    await db.electoralList.create({
      data: { schoolId: 'daudet', schoolYearId: year.id, candidates: { create: { firstName: 'Alix', lastName: 'Liste', role: 'HEAD_OF_LIST', position: 1, guardianId: 'alix' } } },
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const api = (request: InjectOptions) => callWithToken(context, token, request);
  const post = (url: string, payload: object) => api({ method: 'POST', url, payload });

  async function syncChannels() {
    await post(`${URL}/communities`, { items: [{ jid: 'communaute@g.us', name: 'ALPE' }, { jid: 'ancienne@g.us', name: 'Ancienne', isActive: false }] });
    const synced = await post(`${URL}/sync`, {
      items: [
        { jid: GROUP, name: 'Adhérents', communityJid: 'communaute@g.us', kind: 'CHANNEL', approvalRequired: true, participants: 120, memberParticipants: 110 },
        { jid: 'ancien-canal@g.us', name: 'Ancien canal', communityJid: 'ancienne@g.us' },
      ],
    });
    expect(synced.json()).toEqual({ count: 2 });
  }

  it('serve the channels followed, and set what one expects', async () => {
    await syncChannels();
    const { items } = (await api({ url: URL })).json<{ items: { id: string; name: string; participants: number }[] }>();
    expect(items.map(({ name, participants }) => [name, participants])).toEqual([['Adhérents', 120]]);
    const set = await api({ method: 'PATCH', url: `${URL}/${items[0]?.id}`, payload: { population: 'MEMBERS', requestHandling: 'ACCEPT_IF_CONFORM', isMonitored: true } });
    expect(set.json()).toMatchObject({ population: 'MEMBERS', requestHandling: 'ACCEPT_IF_CONFORM', isMonitored: true });
  });

  it('tell whether a phone belongs to a population, naming no more than the person', async () => {
    const lookUp = async (population: string, phones: string[]) =>
      (await post(`${URL}/lookup`, { population, phones })).json<{ items: { phone: string; isConform: boolean; reason: string | null; guardian: { id: string } | null }[] }>().items;

    const members = await lookUp('MEMBERS', ['06 00 00 01 01', '+33600000102', '0699999999']);
    expect(members.map(({ isConform, reason, guardian }) => [isConform, reason, guardian?.id ?? null])).toEqual([
      [true, null, 'camille'],
      [false, 'NOT_MEMBER', 'jo'],
      [false, 'UNKNOWN', null],
    ]);
    expect(Object.keys(members[0] ?? {}).sort()).toEqual(['guardian', 'isConform', 'phone', 'reason']);
    expect(Object.keys(members[0]?.guardian ?? {}).sort()).toEqual(['firstName', 'id', 'lastName']);

    expect((await lookUp('BUREAU', ['+33600000103', '+33600000101'])).map(({ isConform, reason }) => [isConform, reason])).toEqual([
      [true, null],
      [false, 'NOT_BUREAU'],
    ]);
    // The board: a mandate, or the head of a list of the year.
    expect((await lookUp('BOARD', ['+33600000103', '+33600000104', '+33600000102'])).map(({ isConform }) => isConform)).toEqual([true, true, false]);
    expect((await lookUp('HEADS_OF_LIST', ['+33600000104', '+33600000103'])).map(({ reason }) => reason)).toEqual([null, 'NOT_HEAD_OF_LIST']);
    expect((await lookUp('EVERYONE', ['0699999999']))[0]).toMatchObject({ isConform: true, reason: null });
  });

  it('record gaps and requests by their keys, twice the same', async () => {
    await syncChannels();
    const gap = { key: `${GROUP}:123@lid`, channelJid: GROUP, participantJid: '123@lid', phone: '06 00 00 01 02', whatsappName: 'Jo', reason: 'NOT_MEMBER', seenAt: '2026-12-01T10:00:00Z', guardianId: 'jo' };
    expect((await post(`${URL}/gaps`, { items: [gap] })).json()).toEqual({ count: 1 });
    expect((await post(`${URL}/gaps`, { items: [{ ...gap, seenAt: '2026-12-08T10:00:00Z', isStillPresent: false }] })).json()).toEqual({ count: 1 });

    const recorded = await post(`${URL}/gaps/${encodeURIComponent(gap.key)}/notification`, {
      notifications: 1,
      notifiedAt: '2026-12-09T10:00:00Z',
      result: { message: 'SENT', removals: [] },
    });
    expect(recorded.json()).toMatchObject({ notifications: 1, lastNotificationResult: { message: 'SENT' } });
    const gaps = (await api({ url: `${URL}/gaps`, query: { state: 'TO_HANDLE' } })).json<{ items: Record<string, unknown>[] }>().items;
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({
      phone: '+33600000102',
      firstSeenAt: '2026-12-01T10:00:00.000Z',
      lastSeenAt: '2026-12-08T10:00:00.000Z',
      isStillPresent: false,
      notifications: 1,
      guardian: { id: 'jo' },
    });

    const request = { channelJid: GROUP, requesterJid: '456@lid', phone: '+33600000101', requestedAt: '2026-12-02T10:00:00Z' };
    await post(`${URL}/requests`, { items: [request] });
    await post(`${URL}/requests`, { items: [{ ...request, state: 'HANDLED', decision: 'ACCEPTED', decidedBy: 'BOT', decidedAt: '2026-12-02T10:05:00Z', isConform: true }] });
    expect(await context.app.db.channelRequest.count()).toBe(1);
    const [channel] = (await api({ url: URL })).json<{ items: { id: string }[] }>().items;
    const history = (await api({ url: `${URL}/${channel?.id}/requests`, query: { requester: '456@lid' } })).json<{ items: unknown[] }>().items;
    expect(history).toMatchObject([{ state: 'HANDLED', decision: 'ACCEPTED', decidedBy: 'BOT' }]);

    expect((await post(`${URL}/gaps`, { items: [{ ...gap, channelJid: 'inconnu@g.us' }] })).json()).toMatchObject({ error: 'unknown_channel' });
  });

  it('list the members to invite, one per phone, then none once invited', async () => {
    const first = (await api({ url: `${URL}/invitations` })).json<{ items: { phone: string; guardianIds: string[] }[] }>().items;
    expect(first).toEqual([{ phone: '+33600000101', guardianIds: ['camille', 'dominique'] }]);
    expect((await post(`${URL}/invitations`, { guardianIds: ['camille'], invitedAt: '2026-12-10T10:00:00Z' })).json()).toEqual({ count: 1 });
    // The phone had its message through the other record.
    expect((await api({ url: `${URL}/invitations` })).json()).toEqual({ items: [] });
  });

  it('give the year and its membership form', async () => {
    expect((await api({ url: `${URL}/year` })).json()).toMatchObject({ firstYear: expect.any(Number), membershipUrl: null });
  });

  it('are refused to a token without the scope, and to an editor', async () => {
    const admin = await signIn(context, 'admin@example.org');
    const { token: other } = await createToken(context, admin, ['management:read']);
    expect((await callWithToken(context, other, { url: URL })).statusCode).toBe(403);
    await insertAccount(context, 'redac', 'EDITOR');
    const editor = await signIn(context, 'redac@example.org');
    expect((await call(context, editor, { url: URL })).statusCode).toBe(403);
  });
});
