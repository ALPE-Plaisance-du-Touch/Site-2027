import type { FastifyBaseLogger } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDueJobs } from '../jobs/jobs.js';
import { call, insertBureauMember, signIn, startEmpty, type TestContext } from '../testing/callers.js';
import { archiveJob, archivePeriod, grouped } from './annual-archive.js';

const silent = { info: () => undefined, error: () => undefined, warn: () => undefined } as unknown as FastifyBaseLogger;

describe('grouping counts', () => {
  it('gathers every count under 5 into one « others » line', () => {
    expect(grouped([{ key: 'Daudet', count: 6 }, { key: 'Verne', count: 3 }, { key: 'Pagnol', count: 1 }, { key: 'Vide', count: 0 }])).toEqual([
      { key: 'Daudet', count: 6 },
      { key: 'OTHERS', count: 4 },
    ]);
  });

  it('runs from 25 June to the end of August, in Paris', () => {
    expect(archivePeriod(new Date('2027-06-24T12:00:00Z'))).toBeNull();
    expect(archivePeriod(new Date('2027-06-24T22:30:00Z'))).toBe('2026');
    expect(archivePeriod(new Date('2027-08-31T12:00:00Z'))).toBe('2026');
    expect(archivePeriod(new Date('2027-09-01T12:00:00Z'))).toBeNull();
  });
});

describe('the annual archive', () => {
  let context: TestContext;

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    const year = await db.schoolYear.create({ data: { firstYear: 2026 } });
    const before = await db.schoolYear.create({ data: { firstYear: 2025 } });
    await db.school.createMany({
      data: [
        { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' },
        { id: 'verne', shortName: 'Jules Verne', fullName: 'Collège Jules Verne', slug: 'verne', type: 'MIDDLE', town: 'Plaisance' },
      ],
    });
    // Six families at Daudet, three at Jules Verne: those three are too few to be shown.
    for (let index = 0; index < 9; index += 1) {
      const atDaudet = index < 6;
      await db.family.create({
        data: {
          id: `famille-${index}`,
          name: `Nom${index}`,
          children: { create: { rank: 1, schoolId: atDaudet ? 'daudet' : 'verne', level: atDaudet ? 'CE2' : 'SIXIEME' } },
          memberships: {
            create: [
              { schoolYearId: year.id, joinedAt: new Date('2026-09-10T10:00:00Z'), status: 'VALIDATED', paymentMeans: index < 7 ? 'CARD' : 'CHEQUE', feeCents: 1500, donationCents: index === 0 ? 500 : 0, origin: 'MANUAL' },
              ...(index < 5 ? [{ schoolYearId: before.id, joinedAt: new Date('2025-09-10T10:00:00Z'), status: 'VALIDATED' as const, paymentMeans: 'CARD' as const, origin: 'MANUAL' as const }] : []),
            ],
          },
        },
      });
    }
    // A cheque never received: not a member.
    await db.family.create({
      data: { name: 'Attente', memberships: { create: { schoolYearId: year.id, joinedAt: new Date(), status: 'PENDING', paymentMeans: 'CHEQUE', origin: 'MANUAL' } } },
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  it('is generated once, on 25 June, with counts only', async () => {
    const job = archiveJob(context.app.db);
    await runDueJobs(context.app.db, [job], silent, new Date('2027-06-24T10:00:00Z'));
    expect(await context.app.db.annualArchive.count()).toBe(0);
    await runDueJobs(context.app.db, [job], silent, new Date('2027-06-25T10:00:00Z'));
    await runDueJobs(context.app.db, [job], silent, new Date('2027-07-10T10:00:00Z'));
    const [archive, ...others] = await context.app.db.annualArchive.findMany();
    expect(others).toEqual([]);
    expect(archive).toMatchObject({ firstYear: 2026, origin: 'GENERATED' });
    expect(archive?.counts).toEqual({
      memberFamilies: 9,
      byPath: [{ key: 'REJOINED', count: 5 }, { key: 'OTHERS', count: 4 }],
      bySchool: [{ key: 'Daudet', count: 6 }, { key: 'OTHERS', count: 3 }],
      bySchoolType: [{ key: 'ELEMENTARY', count: 6 }, { key: 'OTHERS', count: 3 }],
      byLevel: [{ key: 'CE2', count: 6 }, { key: 'OTHERS', count: 3 }],
      childrenBySchool: [{ key: 'Daudet', count: 6 }, { key: 'OTHERS', count: 3 }],
      childrenByLevel: [{ key: 'CE2', count: 6 }, { key: 'OTHERS', count: 3 }],
      membershipsByMeans: [{ key: 'CARD', count: 7 }, { key: 'OTHERS', count: 2 }],
      feesCents: 13500,
      donationsCents: 500,
    });
    // No family, no name, no identifier.
    const text = JSON.stringify(archive?.counts);
    expect(text).not.toMatch(/famille-|Nom\d/);
  });

  it('is typed for a year before the site, grouped the same way, never over a generated one', async () => {
    await insertBureauMember(context, 'secretaire');
    const bureau = await signIn(context, 'secretaire@example.org');
    const counts = {
      memberFamilies: 120,
      byPath: [{ key: 'NEW', count: 40 }, { key: 'REJOINED', count: 78 }, { key: 'RETURNING', count: 2 }],
      bySchool: [{ key: 'Daudet', count: 70 }, { key: 'Galilée', count: 4 }],
      bySchoolType: [],
      byLevel: [],
      childrenBySchool: [],
      childrenByLevel: [],
      membershipsByMeans: [{ key: 'CARD', count: 120 }],
      feesCents: 120000,
      donationsCents: 3000,
    };
    const typed = await call(context, bureau, { method: 'PUT', url: '/api/archives/2019', payload: counts });
    expect(typed.json()).toMatchObject({ origin: 'TYPED', counts: { byPath: [{ key: 'REJOINED', count: 78 }, { key: 'NEW', count: 40 }, { key: 'OTHERS', count: 2 }] } });
    expect((await call(context, bureau, { url: '/api/archives/2019' })).json()).toMatchObject({ counts: { bySchool: [{ key: 'Daudet', count: 70 }, { key: 'OTHERS', count: 4 }] } });

    // 2025-2026, generated on 25 June 2026.
    await archiveJob(context.app.db).run(new Date('2026-06-25T10:00:00Z'));
    expect((await call(context, bureau, { method: 'PUT', url: '/api/archives/2025', payload: counts })).json()).toMatchObject({ error: 'generated_archive' });
    expect((await call(context, bureau, { method: 'PUT', url: '/api/archives/2100', payload: counts })).json()).toMatchObject({ error: 'not_past' });
    expect((await call(context, bureau, { url: '/api/archives' })).json()).toMatchObject({ items: [{ firstYear: 2025, origin: 'GENERATED' }, { firstYear: 2019, origin: 'TYPED' }] });
  });
});
