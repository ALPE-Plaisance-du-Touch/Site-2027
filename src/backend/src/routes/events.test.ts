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

const URL = '/api/events';
const DAY_MS = 86_400_000;

interface Event {
  id: string;
  slug: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string | null;
  schoolYear: string;
  visibility: string;
  status: string;
  place: { name: string } | null;
  action: { slug: string } | null;
}

/** A day in Paris, some days from now, as given for an all-day event. */
const day = (fromNow: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + fromNow * DAY_MS));
const instant = (fromNow: number) => new Date(Date.now() + fromNow * DAY_MS).toISOString();

describe('events', () => {
  let context: TestContext;
  let editor: string;
  let placeId: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
    const { db } = context.app;
    await db.contentAction.create({
      data: { id: 'bourse', name: 'Bourse', slug: 'bourse', summary: 'Bourse', position: 1, body: {} },
    });
    placeId = (await db.place.create({ data: { name: 'Espace Monestié', postalAddress: 'Plaisance du Touch' } })).id;
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, editor, { method: 'POST', url: URL, payload });
  const created = async (payload: object) => {
    const response = await create(payload);
    expect(response.statusCode).toBe(201);
    return response.json<Event>();
  };
  const list = async (query: Record<string, string> = {}, cookie = editor) =>
    (await call(context, cookie, { url: URL, query })).json<{ items: Event[]; total: number }>().items;

  it('are given by days when all day, by instants otherwise, with their school year', async () => {
    const sale = await created({
      title: 'Bourse de printemps',
      slug: 'bourse-printemps',
      type: 'CLOTHES_SALE',
      allDay: true,
      startsAt: '2027-03-27',
      endsAt: '2027-03-28',
      placeId,
      actionId: 'bourse',
    });
    expect(sale).toMatchObject({
      allDay: true,
      startsAt: '2027-03-27',
      endsAt: '2027-03-28',
      schoolYear: '2026-2027',
      place: { name: 'Espace Monestié' },
      action: { slug: 'bourse' },
      visibility: 'PUBLIC',
      status: 'DRAFT',
    });

    // 31 August, 23:30 in Paris is still the year before.
    const meeting = await created({
      title: 'Réunion de rentrée',
      slug: 'reunion-rentree',
      type: 'MEETING',
      startsAt: '2027-08-31T23:30:00+02:00',
      visibility: 'INTERNAL',
    });
    expect(meeting).toMatchObject({ startsAt: '2027-08-31T21:30:00.000Z', endsAt: null, schoolYear: '2026-2027' });
  });

  it.each([
    ['an end before the start', { startsAt: '2027-03-14T20:00:00+01:00', endsAt: '2027-03-14T18:00:00+01:00' }, 'endsAt'],
    ['an all-day event with hours', { allDay: true, startsAt: '2027-03-14T09:00:00+01:00' }, 'startsAt'],
    ['a last day before the first', { allDay: true, startsAt: '2027-03-14', endsAt: '2027-03-13' }, 'endsAt'],
    ['a timed event without an hour', { startsAt: '2027-03-14' }, 'startsAt'],
    ['an unknown place', { startsAt: '2027-03-14', allDay: true, placeId: 'nowhere' }, 'placeId'],
  ])('refuse %s, naming the field', async (_case, fields, field) => {
    const response = await create({ title: 'Assemblée', slug: 'assemblee', type: 'GENERAL_MEETING', ...fields });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toContain(field);
  });

  it('leave the upcoming ones by themselves once over', async () => {
    const past = await created({ title: 'Passé', slug: 'passe', type: 'OTHER', startsAt: instant(-3) });
    const today = await created({ title: 'Aujourd’hui', slug: 'aujourd-hui', type: 'OTHER', allDay: true, startsAt: day(0) });
    const running = await created({
      title: 'En cours',
      slug: 'en-cours',
      type: 'OTHER',
      startsAt: instant(-1),
      endsAt: instant(1),
    });
    const later = await created({ title: 'Plus tard', slug: 'plus-tard', type: 'OTHER', startsAt: instant(10) });

    expect((await list()).map(({ id }) => id)).toEqual([running.id, today.id, later.id]);
    expect((await list({ when: 'past' })).map(({ id }) => id)).toEqual([past.id]);
  });

  it('are listed by action, the source of its upcoming dates', async () => {
    const sale = await created({
      title: 'Bourse',
      slug: 'bourse',
      type: 'CLOTHES_SALE',
      allDay: true,
      startsAt: day(20),
      actionId: 'bourse',
    });
    await created({ title: 'Assemblée', slug: 'assemblee', type: 'GENERAL_MEETING', startsAt: instant(30) });

    expect((await list({ action: 'bourse' })).map(({ id }) => id)).toEqual([sale.id]);
  });

  it('change from timed to all day with their dates given again', async () => {
    const event = await created({ title: 'Forum', slug: 'forum', type: 'CAREERS_FORUM', startsAt: '2027-02-06T09:00:00+01:00' });
    const patch = (payload: object) => call(context, editor, { method: 'PATCH', url: `${URL}/${event.id}`, payload });

    expect((await patch({ allDay: true })).statusCode).toBe(400);
    const changed = await patch({ allDay: true, startsAt: '2027-02-06' });
    expect(changed.json<Event>()).toMatchObject({ allDay: true, startsAt: '2027-02-06', endsAt: '2027-02-06' });

    // The same instant written otherwise changes nothing.
    const again = await patch({ allDay: false, startsAt: '2027-02-06T09:00:00+01:00' });
    expect((await patch({ startsAt: '2027-02-06T08:00:00Z' })).statusCode).toBe(200);
    expect(again.statusCode).toBe(200);
    const lines = await context.app.db.auditLog.count({ where: { objectType: 'EVENT', action: 'UPDATE' } });
    expect(lines).toBe(2);
  });

  it('never show internal ones to a program, whatever its scopes', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    const { token } = await createToken(context, admin, ['content:read', 'content:write']);
    const open = await created({ title: 'Bourse', slug: 'bourse', type: 'CLOTHES_SALE', startsAt: instant(5) });
    const internal = await created({
      title: 'Bureau',
      slug: 'bureau',
      type: 'MEETING',
      startsAt: instant(3),
      visibility: 'INTERNAL',
    });

    expect((await list()).map(({ id }) => id)).toEqual([internal.id, open.id]);
    expect((await list({ visibility: 'INTERNAL' })).map(({ id }) => id)).toEqual([internal.id]);

    const listed = await callWithToken(context, token, { url: URL, query: { visibility: 'INTERNAL' } });
    expect(listed.json<{ items: Event[] }>().items.map(({ id }) => id)).toEqual([open.id]);
    expect((await callWithToken(context, token, { url: `${URL}/${internal.id}` })).statusCode).toBe(404);
    expect(
      (await callWithToken(context, token, { method: 'DELETE', url: `${URL}/${internal.id}` })).statusCode,
    ).toBe(404);
    const hidden = await callWithToken(context, token, {
      method: 'PATCH',
      url: `${URL}/${open.id}`,
      payload: { visibility: 'INTERNAL' },
    });
    expect(hidden.statusCode).toBe(403);
    expect(hidden.json<{ error: string; message: string }>()).toMatchObject({ error: 'import_only' });
    expect(hidden.json<{ message: string }>().message).toContain('visibility');
  });

  it('come with their attendance from a migration, still hidden from other programs', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    const { token: migration } = await createToken(context, admin, ['content:read', 'content:write', 'management:write', 'import:write']);
    const { token: other } = await createToken(context, admin, ['content:read', 'content:write']);
    await context.app.db.guardian.create({ data: { id: 'alix', firstName: 'Alix', lastName: 'Exemple' } });

    const response = await callWithToken(context, migration, {
      method: 'POST',
      url: URL,
      payload: { title: 'Conseil', slug: 'conseil-2019', type: 'MEETING', startsAt: '2019-11-12T18:00:00.000Z', visibility: 'INTERNAL' },
    });
    expect(response.statusCode).toBe(201);
    const { id } = response.json<Event>();
    expect((await callWithToken(context, migration, { url: `${URL}/${id}` })).statusCode).toBe(200);

    const attendance = await callWithToken(context, migration, {
      method: 'POST',
      url: `/api/attendance/events/${id}`,
      payload: { present: ['alix'], absent: [] },
    });
    expect(attendance.statusCode).toBe(200);
    expect(attendance.json<{ attendees: { id: string }[] }>().attendees.map((person) => person.id)).toEqual(['alix']);

    expect((await callWithToken(context, other, { url: `${URL}/${id}` })).statusCode).toBe(404);
    const listed = await callWithToken(context, other, { url: URL, query: { when: 'past' } });
    expect(listed.json<{ items: Event[] }>().items).toEqual([]);
  });
});
