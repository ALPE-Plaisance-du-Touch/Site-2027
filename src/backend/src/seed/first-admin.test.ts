import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, resetDatabase, testConfig } from '../testing/test-app.js';
import { bureauInForce } from '../reference/in-force.js';
import {
  seedDemoAccounts,
  seedDemoContent,
  seedDemoFamilies,
  seedDemoMedia,
  seedDemoReference,
  seedDemoSettings,
} from './demo.js';
import { detectDuplicates } from '../management/duplicates.js';
import { ensureFirstAdmin } from './first-admin.js';

describe('seeds', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app.db);
  });

  afterAll(async () => {
    await app.close();
  });

  const listAdmins = () =>
    app.db.user.findMany({
      where: { role: 'ADMIN', disabledAt: null },
      select: { email: true, emailVerified: true },
    });

  it('creates the first administrator once', async () => {
    expect(await ensureFirstAdmin(app.db, 'Premier@Example.org')).toBe(true);
    expect(await ensureFirstAdmin(app.db, 'second@example.org')).toBe(false);

    expect(await listAdmins()).toEqual([{ email: 'premier@example.org', emailVerified: true }]);
  });

  it('promotes the account when the address already has one', async () => {
    await app.db.user.create({
      data: { id: 'u1', name: 'Camille', email: 'camille@example.org', origin: 'ADMINISTRATOR' },
    });

    expect(await ensureFirstAdmin(app.db, 'camille@example.org')).toBe(true);
    expect(await app.db.user.count()).toBe(1);
    expect(await listAdmins()).toHaveLength(1);
  });

  it('refuses to create demonstration data unless asked', async () => {
    await expect(seedDemoAccounts(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    await expect(seedDemoReference(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    await expect(seedDemoMedia(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    expect(await app.db.schoolYear.count()).toBe(0);
    expect(await app.db.user.count()).toBe(0);
  });

  it('creates one demonstration account per kind of right and one disabled, once', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });

    expect(await seedDemoAccounts(app.db, config)).toBe(6);
    expect(await seedDemoAccounts(app.db, config)).toBe(0);
    const active = await app.db.user.findMany({ where: { disabledAt: null } });
    expect(active.map(({ role }) => role).sort()).toEqual([
      'ADMIN',
      'EDITOR',
      'READER',
      'READER',
      'READER',
    ]);
  });

  it('creates a team in office whatever the date, once', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });
    const inOffice = (date: Date) =>
      app.db.mandate.count({ where: { ...bureauInForce(date), guardian: { account: { isNot: null } } } });
    const today = new Date();
    const inAYear = new Date(today);
    inAYear.setUTCFullYear(today.getUTCFullYear() + 1);

    expect(await seedDemoReference(app.db, config, today)).toBeGreaterThan(0);
    await seedDemoAccounts(app.db, config);
    expect(await seedDemoReference(app.db, config, today)).toBe(0);
    expect([await inOffice(today), await inOffice(inAYear)]).toEqual([1, 0]);

    await seedDemoReference(app.db, config, inAYear);
    expect(await inOffice(inAYear)).toBe(1);
    const years = await app.db.schoolYear.findMany();
    expect(years).toHaveLength(4);
  });

  it('adds the demonstration files once, some without alt text', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });

    expect(await seedDemoMedia(app.db, config)).toBe(7);
    expect(await seedDemoMedia(app.db, config)).toBe(0);
    const files = await app.db.media.findMany({ select: { kind: true, altText: true } });
    expect(files.filter(({ kind }) => kind === 'DOCUMENT')).toHaveLength(1);
    expect(files.filter(({ kind }) => kind === 'AUDIO')).toHaveLength(1);
    expect(files.filter(({ kind, altText }) => kind === 'IMAGE' && !altText)).toHaveLength(1);
  });

  it('adds the actions of the site, pages, news and an agenda once, after their files', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });
    await expect(seedDemoContent(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    await seedDemoReference(app.db, config);
    await seedDemoMedia(app.db, config);

    // 5 actions, 6 pages, 3 places, 6 news items and 5 events.
    expect(await seedDemoContent(app.db, config)).toBe(28);
    expect(await seedDemoContent(app.db, config)).toBe(0);
    const drafts = await app.db.contentAction.findMany({ where: { state: 'DRAFT' } });
    // Its poster lacks alt text: the publication rule keeps it a draft.
    expect(drafts.map(({ slug }) => slug)).toEqual(['forum-des-metiers']);
    const children = await app.db.page.count({ where: { parent: { slug: 'association' } } });
    expect(children).toBe(2);
    expect(await app.db.mediaUse.count()).toBeGreaterThan(0);

    const now = new Date();
    const upcoming = await app.db.event.groupBy({
      by: ['visibility'],
      where: { endsAt: { gt: now } },
      _count: true,
    });
    expect(upcoming.map(({ visibility, _count }) => `${visibility}:${_count}`).sort()).toEqual([
      'INTERNAL:1',
      'PUBLIC:2',
    ]);
    expect(await app.db.event.count({ where: { endsAt: { lte: now } } })).toBe(2);
    expect(await app.db.news.count({ where: { schools: { some: {} } } })).toBe(3);
  });

  it('creates the demonstration families once, with members of the team among their parents', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });
    await expect(seedDemoFamilies(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    await seedDemoReference(app.db, config);

    expect(await seedDemoFamilies(app.db, config)).toBe(4);
    expect(await seedDemoFamilies(app.db, config)).toBe(0);
    expect(await app.db.guardian.count({ where: { id: 'demo-dominique', familyId: 'demo-famille-demo', rank: 'FIRST' } })).toBe(1);
    expect(await app.db.child.count({ where: { otherSchool: { not: null } } })).toBe(1);
    expect(await app.db.child.count()).toBe(7);
    expect(await app.db.membership.count()).toBe(8);

    // The duplicates of the demonstration wait for a decision; the couple is none.
    expect(await detectDuplicates(app.db, { type: 'SYSTEM' })).toEqual({ created: 2, automatic: [] });
    const groups = await app.db.duplicateGroup.findMany({ orderBy: { key: 'asc' } });
    expect(await app.db.electoralList.count()).toBe(2);
    expect(await app.db.candidate.count({ where: { role: 'HEAD_OF_LIST' } })).toBe(2);
    expect(groups.map(({ guardianIds, strength }) => [guardianIds.join(' '), strength])).toEqual([
      ['demo-doublon-charlie-1 demo-doublon-charlie-2', 'NAME_ONLY'],
      ['demo-doublon-max demo-doublon-maxime demo-doublon-sans-prenom', 'STRONG'],
    ]);
    expect(await app.db.membership.count({ where: { status: 'PENDING', paymentMeans: 'CHEQUE' } })).toBe(1);
  });

  it('sets the settings, the photos of the team and a few messages once, after the files', async () => {
    const config = testConfig({ DEMO_DATA: 'true' });
    await expect(seedDemoSettings(app.db, testConfig())).rejects.toThrowError('DEMO_DATA');
    await seedDemoReference(app.db, config);
    await seedDemoMedia(app.db, config);

    // The settings, 3 photos, 3 messages and a typed archive; no event yet to attend.
    expect(await seedDemoSettings(app.db, config)).toBe(8);
    expect(await seedDemoSettings(app.db, config)).toBe(0);
    const team = (await app.inject({ url: '/api/public/team' })).json<{ bureau: { photoId: string | null }[] }>();
    expect(team.bureau.map(({ photoId }) => photoId)).toEqual(['demo-media-portrait-1', 'demo-media-portrait-2', null]);
    expect(await app.db.contactMessage.count({ where: { state: 'TO_HANDLE' } })).toBe(2);
    expect(await app.db.annualArchive.count({ where: { origin: 'TYPED' } })).toBe(1);
  });
});
