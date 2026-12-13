import { writeWithAudit, type AuditAuthor } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { parisClock, type Job } from '../jobs/jobs.js';
import { currentFirstYear } from '../reference/school-years.js';
import { COUNTED, familyPath } from './member-quality.js';

/**
 * The yearly snapshot of `modele-donnees.md`, « Archive annuelle »: counts, never a person. Any
 * count under 5 joins an « others » line: a smaller one may point at a family.
 */

export const ARCHIVE_MANAGERS = 'BUREAU';
export const THRESHOLD = 5;
/** The key of the line that gathers the counts under the threshold. */
export const OTHERS = 'OTHERS';
/** A school typed by hand rather than chosen from the list. */
export const TYPED_SCHOOL = 'TYPED_SCHOOL';
export const UNKNOWN_LEVEL = 'UNKNOWN';

export interface Count {
  /** A school's short name, or a code: level, school type, path, payment means, or OTHERS. */
  key: string;
  count: number;
}

export interface ArchiveCounts {
  memberFamilies: number;
  byPath: Count[];
  bySchool: Count[];
  bySchoolType: Count[];
  byLevel: Count[];
  childrenBySchool: Count[];
  childrenByLevel: Count[];
  membershipsByMeans: Count[];
  feesCents: number;
  donationsCents: number;
}

export const BREAKDOWNS = ['byPath', 'bySchool', 'bySchoolType', 'byLevel', 'childrenBySchool', 'childrenByLevel', 'membershipsByMeans'] as const;

/** The largest first; whatever is under the threshold summed into one « others » line. */
export function grouped(counts: Iterable<Count>): Count[] {
  const totals = new Map<string, number>();
  for (const { key, count } of counts) totals.set(key, (totals.get(key) ?? 0) + count);
  const kept: Count[] = [];
  let others = 0;
  for (const [key, count] of totals) {
    if (count <= 0) continue;
    if (count < THRESHOLD || key === OTHERS) others += count;
    else kept.push({ key, count });
  }
  kept.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return others > 0 ? [...kept, { key: OTHERS, count: others }] : kept;
}

const tally = (keys: string[]): Count[] => {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return grouped([...counts].map(([key, count]) => ({ key, count })));
};

/** What the year starting in `firstYear` amounts to, from the validated memberships. */
export async function computeArchive(db: Pick<Database, 'membership'>, firstYear: number): Promise<ArchiveCounts> {
  const memberships = await db.membership.findMany({
    where: { schoolYear: { firstYear }, status: { in: [...COUNTED] } },
    select: {
      familyId: true,
      paymentMeans: true,
      feeCents: true,
      donationCents: true,
      family: {
        select: {
          memberships: { where: { status: { in: [...COUNTED] } }, select: { schoolYear: { select: { firstYear: true } } } },
          children: { select: { otherSchool: true, level: true, school: { select: { shortName: true, type: true } } } },
        },
      },
    },
  });
  const families = new Map(memberships.map(({ familyId, family }) => [familyId, family]));
  const perFamily = (keysOf: (family: (typeof memberships)[number]['family']) => string[]) =>
    tally([...families.values()].flatMap((family) => [...new Set(keysOf(family))]));
  const children = [...families.values()].flatMap(({ children: list }) => list);
  const schoolOf = (child: (typeof children)[number]) => child.school?.shortName ?? TYPED_SCHOOL;

  return {
    memberFamilies: families.size,
    byPath: tally(
      [...families.values()].map(({ memberships: joined }) => familyPath(joined.map(({ schoolYear }) => schoolYear.firstYear), firstYear) ?? 'NEW'),
    ),
    bySchool: perFamily((family) => family.children.map(schoolOf)),
    bySchoolType: perFamily((family) => family.children.flatMap(({ school }) => (school ? [school.type] : []))),
    byLevel: perFamily((family) => family.children.map(({ level }) => level ?? UNKNOWN_LEVEL)),
    childrenBySchool: tally(children.map(schoolOf)),
    childrenByLevel: tally(children.map(({ level }) => level ?? UNKNOWN_LEVEL)),
    membershipsByMeans: tally(memberships.map(({ paymentMeans }) => paymentMeans)),
    feesCents: memberships.reduce((sum, { feeCents }) => sum + feeCents, 0),
    donationsCents: memberships.reduce((sum, { donationCents }) => sum + donationCents, 0),
  };
}

/** Typed counts, grouped by the same threshold: nothing small enough to point at a family. */
export function groupedCounts(counts: ArchiveCounts): ArchiveCounts {
  return { ...counts, ...Object.fromEntries(BREAKDOWNS.map((name) => [name, grouped(counts[name])])) };
}

/** Generates the archive of a year, or generates it again; a year typed by hand is never replaced. */
export function generateArchive(db: Database, author: AuditAuthor, firstYear: number) {
  return writeWithAudit(db, author, async (tx, audit) => {
    const existing = await tx.annualArchive.findUnique({ where: { firstYear } });
    if (existing?.origin === 'TYPED') throw new ApiError(409, 'typed_archive', 'This year was typed by hand');
    const counts = (await computeArchive(tx, firstYear)) as unknown as Prisma.InputJsonValue;
    const archive = await tx.annualArchive.upsert({
      where: { firstYear },
      create: { firstYear, origin: 'GENERATED', counts },
      update: { counts, generatedAt: new Date() },
    });
    await audit.record({
      action: existing ? 'UPDATE' : 'CREATE',
      objectType: 'ANNUAL_ARCHIVE',
      objectId: String(firstYear),
      summary: existing ? 'Archive annuelle générée à nouveau' : 'Archive annuelle générée',
    });
    return archive;
  });
}

/** A year before the site, typed from what the association has kept. */
export function typeArchive(db: Database, author: AuditAuthor, firstYear: number, counts: ArchiveCounts, now = new Date()) {
  return writeWithAudit(db, author, async (tx, audit) => {
    if (firstYear >= currentFirstYear(now)) throw new ApiError(400, 'not_past', 'Only a year that ended may be typed');
    const existing = await tx.annualArchive.findUnique({ where: { firstYear } });
    if (existing?.origin === 'GENERATED') throw new ApiError(409, 'generated_archive', 'This year was generated by the site');
    const data = groupedCounts(counts) as unknown as Prisma.InputJsonValue;
    const archive = await tx.annualArchive.upsert({
      where: { firstYear },
      create: { firstYear, origin: 'TYPED', counts: data },
      update: { counts: data },
    });
    await audit.record({
      action: existing ? 'UPDATE' : 'CREATE',
      objectType: 'ANNUAL_ARCHIVE',
      objectId: String(firstYear),
      summary: 'Archive annuelle saisie',
    });
    return archive;
  });
}

/** A typed year removed, to type it again from scratch; a generated one is the site's record. */
export function deleteTypedArchive(db: Database, author: AuditAuthor, firstYear: number) {
  return writeWithAudit(db, author, async (tx, audit) => {
    const existing = await tx.annualArchive.findUnique({ where: { firstYear } });
    if (!existing) throw new ApiError(404, 'not_found', 'No archive for this year');
    if (existing.origin === 'GENERATED') throw new ApiError(409, 'generated_archive', 'This year was generated by the site');
    await tx.annualArchive.delete({ where: { firstYear } });
    await audit.record({ action: 'DELETE', objectType: 'ANNUAL_ARCHIVE', objectId: String(firstYear), summary: 'Archive annuelle saisie supprimée' });
  });
}

const JUNE_25 = '06-25';

/** From 25 June in Paris to the end of August: the year that ends. */
export function archivePeriod(now: Date): string | null {
  const day = parisClock(now).day.slice(5);
  return day >= JUNE_25 && day < '09-01' ? String(currentFirstYear(now)) : null;
}

/** Once a year: the archive of the year that ends, unless it exists already. */
export function archiveJob(db: Database): Job {
  return {
    name: 'annual-archive',
    periodOf: archivePeriod,
    async run(now) {
      const firstYear = currentFirstYear(now);
      if ((await db.annualArchive.count({ where: { firstYear } })) > 0) {
        return { status: 'SKIPPED', message: 'L’archive de cette année existe déjà.' };
      }
      await generateArchive(db, { type: 'SYSTEM' }, firstYear);
      return { status: 'SUCCEEDED', summary: { firstYear } };
    },
  };
}
