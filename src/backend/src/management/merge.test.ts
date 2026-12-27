import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { membershipFirstYear } from '../reference/school-years.js';
import { insertAccount, startEmpty, type TestContext } from '../testing/callers.js';
import { detectAndMerge, mergeGroup } from './merge.js';

const SYSTEM = { type: 'SYSTEM' } as const;

describe('merging duplicates', () => {
  let context: TestContext;
  let yearId: string;

  const services = () => ({ db: context.app.db, mailer: context.mailer, log: context.app.log, siteUrl: 'http://localhost:3000' });

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    yearId = (await db.schoolYear.create({ data: { firstYear: membershipFirstYear() } })).id;
    await db.school.create({ data: { id: 'daudet', shortName: 'Daudet', fullName: 'École Daudet', slug: 'daudet', type: 'ELEMENTARY', town: 'Plaisance' } });
    // Camille twice: once in a family that joined this year, once in an older one with a mandate.
    await db.family.create({
      data: {
        id: 'martin',
        name: 'Martin',
        notes: 'Note A',
        guardians: { create: { id: 'camille-1', firstName: 'Camille', lastName: 'Martin', email: 'camille@example.org', rank: 'FIRST' } },
        children: { create: { rank: 1, schoolId: 'daudet', level: 'CE2' } },
        memberships: { create: { schoolYearId: yearId, joinedAt: new Date(), status: 'VALIDATED', paymentMeans: 'CARD', origin: 'MANUAL' } },
      },
    });
    await db.family.create({
      data: {
        id: 'martin-ancienne',
        name: 'Martin',
        notes: 'Note B',
        guardians: { create: { id: 'camille-2', firstName: 'Camille', lastName: 'Martin', email: 'CAMILLE@example.org', phone: '+33612345678', occupation: 'Infirmière', rank: 'FIRST' } },
        children: { create: [{ rank: 1, schoolId: 'daudet', level: 'CE2' }, { rank: 2, otherSchool: 'Lycée Saint-Exupéry' }] },
      },
    });
    await db.mandate.create({ data: { id: 'mandat', schoolYearId: yearId, guardianId: 'camille-2', function: 'SECRETARY', body: 'BUREAU', position: 1 } });
    await insertAccount(context, 'compte', 'READER', { guardian: { connect: { id: 'camille-2' } } });
  });

  afterEach(async () => {
    await context.app.close();
  });

  it('merges a strong group of one first name by itself, moving every link', async () => {
    const { db } = context.app;
    await db.event.create({
      data: { id: 'ag', title: 'AG', slug: 'ag', startsAt: new Date(), type: 'GENERAL_MEETING', body: { type: 'doc', content: [] }, visibility: 'INTERNAL', attendances: { create: { guardianId: 'camille-1' } } },
    });
    expect(await detectAndMerge(services(), SYSTEM)).toEqual({ created: 1, merged: 1, failed: 0 });

    // The record with an account and a mandate is kept, completed; the family that joined is kept.
    const [kept] = await db.guardian.findMany({ include: { account: true, mandates: true } });
    expect(await db.guardian.count()).toBe(1);
    expect(kept).toMatchObject({ id: 'camille-2', familyId: 'martin', rank: 'FIRST', phone: '+33612345678', occupation: 'Infirmière' });
    expect(kept?.account?.id).toBe('compte');
    expect(kept?.mandates.map(({ id }) => id)).toEqual(['mandat']);

    const family = await db.family.findUniqueOrThrow({ where: { id: 'martin' }, include: { children: { orderBy: { rank: 'asc' } }, memberships: true } });
    expect(await db.family.count()).toBe(1);
    expect(family.notes).toBe('Note A\n\nNote B');
    // The same child is not doubled; the other one follows.
    expect(family.children.map(({ rank, schoolId, otherSchool }) => [rank, schoolId ?? otherSchool])).toEqual([
      [1, 'daudet'],
      [2, 'Lycée Saint-Exupéry'],
    ]);
    expect(family.memberships).toHaveLength(1);

    // No link points at a record removed: attendance follows the person.
    expect(await db.mandate.count({ where: { guardianId: null } })).toBe(0);
    expect(await db.attendance.findMany({ select: { guardianId: true } })).toEqual([{ guardianId: 'camille-2' }]);
    const group = await db.duplicateGroup.findFirstOrThrow();
    expect(group).toMatchObject({ state: 'MERGED' });
    expect(group.result).toContain('camille-1');
    const lines = await db.auditLog.findMany({ where: { objectType: 'DUPLICATE_GROUP', action: 'UPDATE' } });
    expect(lines[0]?.summary).toContain('camille-2');
    expect(lines[0]?.summary).toContain('camille-1');
  });

  it('leaves everything as it was when a merge fails half way', async () => {
    const { db } = context.app;
    // Two first names: waits for a decision.
    await db.guardian.update({ where: { id: 'camille-1' }, data: { firstName: 'Camila' } });
    await db.guardian.create({ data: { id: 'sans-prenom', firstName: '', lastName: 'Martin', email: 'camille@example.org' } });
    expect(await detectAndMerge(services(), SYSTEM)).toMatchObject({ created: 1, merged: 0 });
    const group = await db.duplicateGroup.findFirstOrThrow();

    const before = await Promise.all([db.guardian.findMany({ orderBy: { id: 'asc' } }), db.family.findMany({ orderBy: { id: 'asc' } }), db.child.findMany({ orderBy: { id: 'asc' } }), db.mandate.findMany()]);
    await expect(
      mergeGroup(services(), SYSTEM, group.id, { keepId: 'camille-1' }, {
        afterLinksMoved: () => Promise.reject(new Error('Coupure')),
      }),
    ).rejects.toThrow('Coupure');
    const after = await Promise.all([db.guardian.findMany({ orderBy: { id: 'asc' } }), db.family.findMany({ orderBy: { id: 'asc' } }), db.child.findMany({ orderBy: { id: 'asc' } }), db.mandate.findMany()]);
    expect(after).toEqual(before);
    expect(await db.duplicateGroup.findUniqueOrThrow({ where: { id: group.id } })).toMatchObject({ state: 'PENDING' });
  });

  it('is refused, and says why, when two records hold an account', async () => {
    await insertAccount(context, 'autre', 'READER', { guardian: { connect: { id: 'camille-1' } } });
    expect(await detectAndMerge(services(), SYSTEM)).toMatchObject({ merged: 0, failed: 1 });
    const group = await context.app.db.duplicateGroup.findFirstOrThrow();
    expect(group).toMatchObject({ state: 'FAILED' });
    expect(group.result).toMatch(/liées à un compte/);
    expect(await context.app.db.guardian.count()).toBe(2);
  });
});
