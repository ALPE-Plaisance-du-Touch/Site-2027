import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, insertAccount, insertMedia, signIn, startEmpty, type TestContext } from '../testing/callers.js';

interface Line {
  author: { type: string; id: string | null; name: string | null };
  object: { id: string; name: string | null };
  action: string;
  summary: string;
  changes: object[];
}

describe('reading the audit log', () => {
  let context: TestContext;
  let admin: string;

  beforeAll(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    await insertAccount(context, 'sacha', 'EDITOR');
    await context.app.db.auditLog.createMany({
      data: [
        {
          createdAt: new Date('2026-01-10T12:00:00Z'),
          authorType: 'SYSTEM',
          action: 'DISABLE',
          objectType: 'ACCOUNT',
          objectId: 'gone',
          summary: 'Ancienne ligne',
        },
        {
          createdAt: new Date('2026-02-10T12:00:00Z'),
          authorType: 'ACCOUNT',
          authorId: 'gone',
          action: 'UPDATE',
          objectType: 'ACCOUNT',
          objectId: 'sacha',
          summary: 'Par un compte supprimé',
          changes: [{ field: 'role', from: 'READER', to: 'EDITOR' }, { field: 'name' }],
        },
      ],
    });
    admin = await signIn(context, 'admin@example.org');
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function read(query: Record<string, string> = {}) {
    const response = await call(context, admin, { url: '/api/audit-log', query });
    expect(response.statusCode).toBe(200);
    return response.json<{ items: Line[]; total: number }>();
  }

  it('lists the newest line first, with current names', async () => {
    const { items, total } = await read();

    expect(total).toBe(3);
    expect(items.map(({ action }) => action)).toEqual(['SIGN_IN', 'UPDATE', 'DISABLE']);
    expect(items[0]).toMatchObject({
      author: { type: 'ACCOUNT', id: 'admin', name: 'Personne admin' },
      object: { id: 'admin', name: 'Personne admin' },
      summary: 'Connexion',
      changes: [],
    });
  });

  it('shows no name for a deleted account or the system', async () => {
    const { items } = await read();

    expect(items[1]).toMatchObject({
      author: { type: 'ACCOUNT', id: 'gone', name: null },
      object: { name: 'Personne sacha' },
      changes: [{ field: 'role', from: 'READER', to: 'EDITOR' }, { field: 'name' }],
    });
    expect(items[2]).toMatchObject({
      author: { type: 'SYSTEM', id: null, name: null },
      object: { id: 'gone', name: null },
    });
  });

  it.each([
    ['start', { from: '2026-02-01T00:00:00Z' }, ['SIGN_IN', 'UPDATE']],
    ['end', { to: '2026-02-01T00:00:00Z' }, ['DISABLE']],
    ['both ends', { from: '2026-02-01T00:00:00Z', to: '2026-03-01T00:00:00Z' }, ['UPDATE']],
    ['author', { authorId: 'gone' }, ['UPDATE']],
    ['kind of author', { authorType: 'SYSTEM' }, ['DISABLE']],
    ['action', { action: 'SIGN_IN' }, ['SIGN_IN']],
    ['object', { objectType: 'ACCOUNT' }, ['SIGN_IN', 'UPDATE', 'DISABLE']],
    ['page', { pageSize: '1', page: '2' }, ['UPDATE']],
  ])('filters by %s', async (_case, query, expected) => {
    expect((await read(query)).items.map(({ action }) => action)).toEqual(expected);
  });

  it('refuses a filter it does not know', async () => {
    for (const query of [{ action: 'HACK' }, { from: 'yesterday' }, { pageSize: '1000' }]) {
      const response = await call(context, admin, { url: '/api/audit-log', query });
      expect(response.statusCode).toBe(400);
    }
  });

  it('names a file of the library by its file name', async () => {
    await insertMedia(context, 'kermesse');
    await context.app.db.auditLog.create({
      data: { authorType: 'SYSTEM', action: 'CREATE', objectType: 'MEDIA', objectId: 'kermesse', summary: 'Fichier ajouté' },
    });

    const { items } = await read({ objectType: 'MEDIA' });
    expect(items[0]?.object).toMatchObject({ id: 'kermesse', name: 'kermesse.png' });
  });

  it('names a content by its title', async () => {
    await context.app.db.page.create({ data: { id: 'statuts', title: 'Statuts', slug: 'statuts', position: 1, body: {} } });
    await context.app.db.auditLog.create({
      data: { authorType: 'SYSTEM', action: 'CREATE', objectType: 'PAGE', objectId: 'statuts', summary: 'Page créée' },
    });

    const { items } = await read({ objectType: 'PAGE' });
    expect(items[0]?.object).toMatchObject({ id: 'statuts', name: 'Statuts' });
  });

  it('offers no way to write', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const response = await call(context, admin, { method, url: '/api/audit-log' });
      expect(response.statusCode).toBe(404);
    }
  });
});
