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

interface Redirect {
  id: string;
  source: string;
  target: string;
  permanent: boolean;
}

describe('redirects', () => {
  let context: TestContext;
  let admin: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    await insertAccount(context, 'editor', 'EDITOR');
    admin = await signIn(context, 'admin@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const create = (payload: object) => call(context, admin, { method: 'POST', url: '/api/redirects', payload });
  const errorOf = async (payload: object) => {
    const response = await create(payload);
    return [response.statusCode, response.json<{ error: string }>().error];
  };

  it('store a former address once, whatever its case and final slash', async () => {
    const created = await create({ source: '/LAssociation/Lequipe-ALPE/', target: '/association/equipe' });
    expect(created.statusCode).toBe(201);
    expect(created.json<Redirect>()).toMatchObject({
      source: '/lassociation/lequipe-alpe',
      target: '/association/equipe',
      permanent: true,
    });

    expect(await errorOf({ source: '/lassociation/lequipe-alpe', target: '/association' })).toEqual([409, 'source_taken']);

    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'REDIRECT' } });
    expect(line).toMatchObject({ action: 'CREATE', summary: 'Redirection créée' });
  });

  it('refuse reserved sources, insecure targets and every chain', async () => {
    expect(await errorOf({ source: '/', target: '/association' })).toEqual([400, 'reserved_source']);
    expect(await errorOf({ source: '/admin/comptes', target: '/association' })).toEqual([400, 'reserved_source']);
    expect(await errorOf({ source: '/api/news', target: '/association' })).toEqual([400, 'reserved_source']);
    expect(await errorOf({ source: '/_next/x', target: '/association' })).toEqual([400, 'reserved_source']);
    for (const source of ['/connexion', '/Mon-Compte/', '/ma-famille']) {
      expect(await errorOf({ source, target: '/association' }), source).toEqual([400, 'reserved_source']);
    }
    expect((await create({ source: '/mon-compte/modifier-mon-foyer/', target: '/connexion' })).statusCode).toBe(201);
    expect(await errorOf({ source: '/ancien', target: 'http://example.org' })).toEqual([400, 'insecure_target']);
    expect(await errorOf({ source: '/ancien', target: '/Ancien/' })).toEqual([400, 'target_is_source']);

    await create({ source: '/ancien', target: '/nouveau' });
    // Its destination would lead on again, or another redirect would lead to its address.
    expect(await errorOf({ source: '/autre', target: '/ancien/' })).toEqual([400, 'target_is_source']);
    expect(await errorOf({ source: '/nouveau', target: '/ailleurs' })).toEqual([400, 'source_is_target']);

    const external = await create({ source: '/don', target: 'https://www.helloasso.com/associations/alpe' });
    expect(external.statusCode).toBe(201);
  });

  it('change and delete, under the same rules', async () => {
    const first = (await create({ source: '/a', target: '/x' })).json<Redirect>();
    const second = (await create({ source: '/b', target: '/y', permanent: false })).json<Redirect>();
    expect(second.permanent).toBe(false);

    const patch = (id: string, payload: object) =>
      call(context, admin, { method: 'PATCH', url: `/api/redirects/${id}`, payload });
    const loop = await patch(second.id, { target: '/a' });
    expect(loop.statusCode).toBe(400);
    expect(loop.json()).toMatchObject({ error: 'target_is_source' });
    // A source moved onto the destination of another would make a chain too.
    expect((await patch(second.id, { source: '/x' })).json()).toMatchObject({ error: 'source_is_target' });

    const changed = await patch(first.id, { target: '/z', permanent: false });
    expect(changed.json<Redirect>()).toMatchObject({ target: '/z', permanent: false });
    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'REDIRECT', action: 'UPDATE' } });
    expect(line?.summary).toBe('Redirection modifiée : destination, type');

    expect((await call(context, admin, { method: 'DELETE', url: `/api/redirects/${first.id}` })).statusCode).toBe(204);
    expect((await call(context, admin, { url: `/api/redirects/${first.id}` })).statusCode).toBe(404);
  });

  it('are listed newest first and searched on either address', async () => {
    await create({ source: '/lassociation', target: '/association' });
    await create({ source: '/category/bourse', target: '/actions/bourse-aux-vetements' });
    const list = (search?: string) =>
      call(context, admin, { url: `/api/redirects${search ? `?search=${search}` : ''}` }).then((response) =>
        response.json<{ items: Redirect[]; total: number }>(),
      );
    expect((await list()).items.map(({ source }) => source)).toEqual(['/category/bourse', '/lassociation']);
    expect((await list('BOURSE')).items.map(({ source }) => source)).toEqual(['/category/bourse']);
    expect((await list('association')).total).toBe(1);
  });

  it('are written 500 at a time by an administrator’s token, in one line of the log', async () => {
    const { token } = await createToken(context, admin, ['content:read', 'content:write']);
    const items = Array.from({ length: 500 }, (_, index) => ({
      source: `/2019/01/01/article-${index}/`,
      target: `/actualites/article-${index}`,
    }));
    const batch = await callWithToken(context, token, { method: 'POST', url: '/api/redirects/batch', payload: { items } });
    expect(batch.statusCode).toBe(201);
    expect(batch.json()).toEqual({ count: 500 });
    expect(await context.app.db.auditLog.count({ where: { objectType: 'REDIRECT' } })).toBe(1);

    // All or none: one refused row writes nothing.
    const refused = await callWithToken(context, token, {
      method: 'POST',
      url: '/api/redirects/batch',
      payload: { items: [{ source: '/c', target: '/d' }, { source: '/2019/01/01/article-1', target: '/e' }] },
    });
    expect(refused.statusCode).toBe(409);
    expect(await context.app.db.redirect.count()).toBe(500);

    const twice = await callWithToken(context, token, {
      method: 'POST',
      url: '/api/redirects/batch',
      payload: { items: [{ source: '/c', target: '/d' }, { source: '/e', target: '/c' }] },
    });
    expect(twice.json()).toMatchObject({ error: 'target_is_source' });
  });

  it('are refused to an editor, and to an editor’s token', async () => {
    const editor = await signIn(context, 'editor@example.org');
    expect((await call(context, editor, { url: '/api/redirects' })).statusCode).toBe(403);
    const { token } = await createToken(context, admin, ['content:write']);
    await context.app.db.apiToken.updateMany({ data: { ownerId: 'editor' } });
    const refused = await callWithToken(context, token, {
      method: 'POST',
      url: '/api/redirects',
      payload: { source: '/a', target: '/b' },
    });
    expect(refused.statusCode).toBe(403);
  });

  it('are public as sources, targets and types only', async () => {
    await create({ source: '/lassociation/', target: '/association' });
    await create({ source: '/ancien-article', target: '/actualites', permanent: false });
    const list = await context.app.inject({ url: '/api/public/redirects' });
    expect(list.json()).toEqual({
      items: [
        { source: '/ancien-article', target: '/actualites', permanent: false },
        { source: '/lassociation', target: '/association', permanent: true },
      ],
    });
  });
});
