import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentFirstYear } from '../reference/school-years.js';
import { call, insertBureauMember, signIn, startEmpty, type TestContext } from '../testing/callers.js';

const URL = '/api/attendance/events';
const EMPTY = { type: 'doc', content: [] };

describe('attendance', () => {
  let context: TestContext;
  let bureau: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertBureauMember(context, 'secretaire');
    bureau = await signIn(context, 'secretaire@example.org');
    const { db } = context.app;
    const during = new Date(`${currentFirstYear() + 1}-03-14T18:00:00Z`);
    const event = (id: string, visibility: 'PUBLIC' | 'INTERNAL') =>
      db.event.create({ data: { id, title: id === 'ag' ? 'Assemblée générale' : 'Bourse', slug: id, startsAt: during, type: 'MEETING', body: EMPTY, visibility } });
    await event('ag', 'INTERNAL');
    await event('bourse', 'PUBLIC');
    await db.guardian.createMany({
      data: [
        { id: 'camille', firstName: 'Camille', lastName: 'Martin' },
        { id: 'dominique', firstName: 'Dominique', lastName: 'Durand' },
      ],
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const post = (url: string, payload: object) => call(context, bureau, { method: 'POST', url, payload });

  it('is ticked on an internal event, and read on each person', async () => {
    const events = (await call(context, bureau, { url: URL })).json<{ items: { id: string; attendees: number }[] }>();
    expect(events.items.map(({ id }) => id)).toEqual(['ag']);

    const ticked = await post(`${URL}/ag`, { present: ['camille', 'dominique'], absent: [] });
    expect(ticked.json<{ attendees: { id: string }[] }>().attendees.map(({ id }) => id)).toEqual(['dominique', 'camille']);
    const unticked = await post(`${URL}/ag`, { present: ['camille'], absent: ['camille', 'dominique'] });
    expect(unticked.json<{ attendees: { id: string }[] }>().attendees.map(({ id }) => id)).toEqual(['camille']);

    const record = await call(context, bureau, { url: '/api/guardians/camille' });
    expect(record.json()).toMatchObject({ attendances: [{ id: 'ag', title: 'Assemblée générale' }] });
    expect((await call(context, bureau, { url: '/api/guardians/dominique' })).json()).toMatchObject({ attendances: [] });
  });

  it('is refused on a public event and for a person unknown', async () => {
    expect((await post(`${URL}/bourse`, { present: ['camille'], absent: [] })).statusCode).toBe(404);
    expect((await post(`${URL}/ag`, { present: ['personne'], absent: [] })).json()).toMatchObject({ error: 'unknown_guardian' });
  });
});
