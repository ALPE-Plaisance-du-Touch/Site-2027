import type { InjectOptions } from 'fastify';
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

const URL = '/api/school-years';

interface Year {
  id: string;
  firstYear: number;
  feeCents: number | null;
  helloAssoFormSlug: string | null;
}

describe('school years', () => {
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

  const create = (payload: object) => call(context, admin, { method: 'POST', url: URL, payload });
  const change = (id: string, payload: object) =>
    call(context, admin, { method: 'PATCH', url: `${URL}/${id}`, payload });
  const stored = () => context.app.db.schoolYear.findMany({ orderBy: { firstYear: 'asc' } });
  const auditLines = () =>
    context.app.db.auditLog.findMany({
      where: { objectType: 'SCHOOL_YEAR' },
      orderBy: { id: 'asc' },
    });

  it('are listed newest first, with their dates', async () => {
    await create({ firstYear: 2020 });
    await create({ firstYear: 2021, feeCents: 1000, helloAssoFormSlug: 'adhesion-2021-2022' });

    const response = await call(context, admin, { url: URL });

    expect(response.json()).toMatchObject({
      total: 2,
      items: [
        {
          firstYear: 2021,
          label: '2021-2022',
          startsOn: '2021-09-01',
          endsOn: '2022-08-31',
          status: 'archived',
          feeCents: 1000,
          helloAssoFormSlug: 'adhesion-2021-2022',
        },
        { label: '2020-2021', feeCents: null, helloAssoFormSlug: null },
      ],
    });
  });

  it('exist once, each with its own campaign', async () => {
    await create({ firstYear: 2026, helloAssoFormSlug: 'adhesion' });
    const { id } = (await create({ firstYear: 2027 })).json<Year>();

    const sameYear = await create({ firstYear: 2026 });
    const sameCampaign = await create({ firstYear: 2028, helloAssoFormSlug: 'adhesion' });
    const movedCampaign = await change(id, { helloAssoFormSlug: 'adhesion' });

    expect([sameYear.statusCode, sameYear.json().error]).toEqual([409, 'year_taken']);
    for (const refused of [sameCampaign, movedCampaign]) {
      expect([refused.statusCode, refused.json().error]).toEqual([409, 'campaign_taken']);
    }
    expect((await stored()).map(({ firstYear }) => firstYear)).toEqual([2026, 2027]);
    expect(await auditLines()).toHaveLength(2);
  });

  it.each([
    { firstYear: 2026, feeCents: -1 },
    { firstYear: 2026, feeCents: 10.5 },
    { firstYear: 2026, helloAssoFormSlug: 'https://www.helloasso.com/adhesion' },
    { firstYear: 2026, helloAssoFormSlug: '' },
    { firstYear: 1986 },
    { feeCents: 1000 },
  ])('refuse %o', async (payload) => {
    expect((await create(payload)).statusCode).toBe(400);
    expect(await stored()).toEqual([]);
  });

  it('change their settings and record the values', async () => {
    const { id } = (await create({ firstYear: 2026, feeCents: 1000 })).json<Year>();

    const changed = await change(id, { feeCents: 1200, helloAssoFormSlug: 'adhesion-2026' });
    const emptied = await change(id, { feeCents: null });
    await change(id, { helloAssoFormSlug: 'adhesion-2026' });

    expect(changed.json()).toMatchObject({ feeCents: 1200, helloAssoFormSlug: 'adhesion-2026' });
    expect(emptied.json()).toMatchObject({ feeCents: null, helloAssoFormSlug: 'adhesion-2026' });
    const lines = await auditLines();
    expect(lines.map(({ summary }) => summary)).toEqual([
      'Année scolaire 2026-2027 créée',
      'Année scolaire 2026-2027 modifiée : cotisation, campagne HelloAsso',
      'Année scolaire 2026-2027 modifiée : cotisation',
    ]);
    expect(lines[1]?.changes).toEqual([
      { field: 'feeCents', from: '1000', to: '1200' },
      { field: 'helloAssoFormSlug', from: null, to: 'adhesion-2026' },
    ]);
  });

  it('can never become another year', async () => {
    const { id } = (await create({ firstYear: 2025 })).json<Year>();
    const { token } = await createToken(context, admin, ['reference:write']);

    for (const payload of [{ firstYear: 2026 }, { firstYear: 2026, feeCents: 1500 }]) {
      await change(id, payload);
      await callWithToken(context, token, { method: 'PATCH', url: `${URL}/${id}`, payload });
    }

    expect((await stored()).map(({ firstYear }) => firstYear)).toEqual([2025]);
  });

  it('are deleted, and keep their name in the log', async () => {
    const { id } = (await create({ firstYear: 2026 })).json<Year>();

    const response = await call(context, admin, { method: 'DELETE', url: `${URL}/${id}` });

    expect(response.statusCode).toBe(204);
    expect(await stored()).toEqual([]);
    expect((await auditLines()).at(-1)?.summary).toBe('Année scolaire 2026-2027 supprimée');
  });

  it('are named in the log that administrators read', async () => {
    await create({ firstYear: 2026 });

    const log = await call(context, admin, {
      url: '/api/audit-log',
      query: { objectType: 'SCHOOL_YEAR' },
    });

    expect(log.json().items).toMatchObject([
      { author: { name: 'Personne admin' }, object: { name: '2026-2027' } },
    ]);
  });

  it('open to a token for reading without opening for writing', async () => {
    const { id } = (await create({ firstYear: 2026 })).json<Year>();
    const { token } = await createToken(context, admin, ['reference:read']);
    const status = async (request: InjectOptions) =>
      (await callWithToken(context, token, { url: `${URL}/${id}`, ...request })).statusCode;

    expect(await status({})).toBe(200);
    expect(await status({ method: 'PATCH', payload: { feeCents: 1 } })).toBe(403);
    expect(await status({ method: 'DELETE' })).toBe(403);
    expect(await stored()).toMatchObject([{ firstYear: 2026, feeCents: null }]);
  });
});
