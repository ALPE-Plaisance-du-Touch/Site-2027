import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

interface Place {
  id: string;
  name: string;
  postalAddress: string;
  events: number;
}

describe('places', () => {
  let context: TestContext;
  let editor: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    editor = await signIn(context, 'editor@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, editor, { method: 'POST', url: '/api/places', payload });

  it('are listed by name, and changed', async () => {
    await create({ name: 'Gymnase', postalAddress: 'Rue du stade, Plaisance du Touch' });
    const created = (await create({ name: ' Espace Monestié ', postalAddress: 'Plaisance du Touch' })).json<Place>();
    expect(created).toMatchObject({ name: 'Espace Monestié', events: 0 });

    const changed = await call(context, editor, {
      method: 'PATCH',
      url: `/api/places/${created.id}`,
      payload: { postalAddress: 'Avenue des Pyrénées, Plaisance du Touch' },
    });
    expect(changed.json<Place>().postalAddress).toBe('Avenue des Pyrénées, Plaisance du Touch');

    const listed = await call(context, editor, { url: '/api/places' });
    expect(listed.json<{ items: Place[] }>().items.map(({ name }) => name)).toEqual(['Espace Monestié', 'Gymnase']);
    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'PLACE', action: 'UPDATE' } });
    expect(line?.summary).toBe('Lieu modifié : adresse');
  });

  it('cannot be deleted while an event takes place there', async () => {
    const place = (await create({ name: 'Espace Monestié', postalAddress: 'Plaisance du Touch' })).json<Place>();
    const event = await call(context, editor, {
      method: 'POST',
      url: '/api/events',
      payload: { title: 'Bourse', slug: 'bourse', type: 'CLOTHES_SALE', startsAt: '2020-03-14', allDay: true, placeId: place.id },
    });
    expect(event.statusCode).toBe(201);

    const refused = await call(context, editor, { method: 'DELETE', url: `/api/places/${place.id}` });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'place_in_use' });

    await call(context, editor, { method: 'DELETE', url: `/api/events/${event.json<{ id: string }>().id}` });
    expect((await call(context, editor, { method: 'DELETE', url: `/api/places/${place.id}` })).statusCode).toBe(204);
  });
});
