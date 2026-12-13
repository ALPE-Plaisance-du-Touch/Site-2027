import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, insertAccount, signIn, startEmpty, type TestContext } from '../testing/callers.js';

describe('settings', () => {
  let context: TestContext;
  let admin: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'admin', 'ADMIN');
    admin = await signIn(context, 'admin@example.org');
  });

  afterEach(async () => {
    await context.app.close();
  });

  const change = (payload: object) => call(context, admin, { method: 'PATCH', url: '/api/settings', payload });

  it('start empty, then hold what an administrator sets', async () => {
    const empty = await call(context, admin, { url: '/api/settings' });
    expect(empty.json()).toEqual({
      contactEmail: null,
      roleEmails: {},
      keyFigures: [],
      facebookUrl: null,
      instagramUrl: null,
      linkedinUrl: null,
      helloAssoOrganization: null,
      membersChannelUrl: null,
    });

    const changed = await change({
      contactEmail: 'contact@alpe.example.org',
      roleEmails: { TREASURER: 'tresorier@alpe.example.org' },
      keyFigures: [{ value: '1 200', label: 'familles adhérentes' }],
      facebookUrl: 'https://www.facebook.com/alpe',
      helloAssoOrganization: 'alpe-plaisance',
    });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      contactEmail: 'contact@alpe.example.org',
      roleEmails: { TREASURER: 'tresorier@alpe.example.org' },
      keyFigures: [{ value: '1 200', label: 'familles adhérentes' }],
      facebookUrl: 'https://www.facebook.com/alpe',
      helloAssoOrganization: 'alpe-plaisance',
    });
    expect((await call(context, admin, { url: '/api/settings' })).json()).toEqual(changed.json());
  });

  it('are journaled by field, without the addresses', async () => {
    await change({ contactEmail: 'contact@alpe.example.org', facebookUrl: 'https://facebook.com/alpe' });
    await change({ contactEmail: 'contact@alpe.example.org' });

    const lines = await context.app.db.auditLog.findMany({ where: { objectType: 'SETTINGS' } });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      action: 'UPDATE',
      authorId: 'admin',
      summary: 'Réglages modifiés : adresse de contact générale, Facebook',
      changes: [
        { field: 'contactEmail' },
        { field: 'facebookUrl', from: null, to: 'https://facebook.com/alpe' },
      ],
    });
  });

  it('refuse a link to another site, a fifth figure and a wrong address', async () => {
    for (const payload of [
      { facebookUrl: 'https://evil.example.org/facebook.com/alpe' },
      { instagramUrl: 'http://instagram.com/alpe' },
      { keyFigures: Array.from({ length: 5 }, () => ({ value: '1', label: 'un' })) },
      { roleEmails: { TREASURER: 'pas une adresse' } },
      { contactEmail: 'pas une adresse' },
    ]) {
      expect((await change(payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await context.app.db.settings.count()).toBe(0);
  });

  it('show the public only the figures and the networks', async () => {
    await change({
      contactEmail: 'contact@alpe.example.org',
      roleEmails: { PRESIDENT: 'presidence@alpe.example.org' },
      linkedinUrl: 'https://www.linkedin.com/company/alpe',
    });
    const shown = await context.app.inject({ url: '/api/public/settings' });
    expect(shown.json()).toEqual({
      keyFigures: [],
      facebookUrl: null,
      instagramUrl: null,
      linkedinUrl: 'https://www.linkedin.com/company/alpe',
      helloAssoOrganization: null,
    });
  });
});
