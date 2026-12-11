import type { AuditAuthor, AuditChange, AuditRecorder, Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { GoverningBody, MandateFunction, Prisma } from '../generated/prisma/client.js';
import { checkContentFiles, recordUses, type ContentFiles } from '../content/publication.js';
import { writeMandates } from './guardians.js';
import { NOT_ENDED } from './in-force.js';
import { labelOfYear } from './school-years.js';

const FUNCTION_LABEL: Record<MandateFunction, string> = {
  PRESIDENT: 'Présidence',
  VICE_PRESIDENT_HIGH: 'Vice-présidence lycée',
  VICE_PRESIDENT_MIDDLE: 'Vice-présidence collège',
  VICE_PRESIDENT_PRIMARY: 'Vice-présidence école',
  TREASURER: 'Trésorerie',
  DEPUTY_TREASURER: 'Trésorerie adjointe',
  SECRETARY: 'Secrétariat',
  DEPUTY_SECRETARY: 'Secrétariat adjoint',
  WEBMASTER: 'Site web',
  COMMUNICATION: 'Communication',
  TECHNICAL_COMMISSION: 'Commission technique',
  MENU_COMMISSION: 'Commission menus',
  BOARD_MEMBER: 'Membre du conseil d’administration',
};

const FUNCTIONS_OF_A_SCHOOL: ReadonlySet<MandateFunction> = new Set([
  'VICE_PRESIDENT_HIGH',
  'VICE_PRESIDENT_MIDDLE',
  'VICE_PRESIDENT_PRIMARY',
]);

const FIELDS = {
  function: 'fonction',
  body: 'instance',
  schoolId: 'établissement',
  functionEmail: 'adresse de fonction',
  displayConsent: 'accord d’affichage',
  photoId: 'photo',
  notes: 'notes internes',
} as const;

export const WITH_DETAILS = {
  schoolYear: { select: { id: true, firstYear: true } },
  guardian: { select: { id: true, firstName: true, lastName: true } },
  school: { select: { id: true, shortName: true } },
} as const;
export type MandateRecord = Prisma.MandateGetPayload<{ include: typeof WITH_DETAILS }>;

/** The part that can be corrected. The person and the year cannot: consent would follow them. */
export interface MandateSettings {
  function: MandateFunction;
  body: GoverningBody;
  schoolId?: string | null;
  functionEmail?: string | null;
  displayConsent?: boolean;
  /** An image of the library, shown on the site with the display consent only. */
  photoId?: string | null;
  notes?: string | null;
}

export interface NewMandate extends MandateSettings {
  schoolYearId: string;
  guardianId: string;
}

export function labelOfMandate(mandate: {
  function: MandateFunction;
  schoolYear: { firstYear: number };
}): string {
  return `${FUNCTION_LABEL[mandate.function]}, ${labelOfYear(mandate.schoolYear.firstYear)}`;
}

async function findMandate(tx: Transaction, id: string): Promise<MandateRecord> {
  const mandate = await tx.mandate.findUnique({ where: { id }, include: WITH_DETAILS });
  if (!mandate) throw new ApiError(404, 'not_found', 'Mandate not found');
  return mandate;
}

function refuseIfEnded(mandate: MandateRecord): void {
  if (mandate.endedAt) throw new ApiError(409, 'mandate_ended', 'This mandate has ended');
}

async function refuseWrongSchool(
  tx: Transaction,
  { function: held, schoolId }: { function: MandateFunction; schoolId: string | null },
): Promise<void> {
  if (!schoolId) return;
  if (!FUNCTIONS_OF_A_SCHOOL.has(held)) {
    throw new ApiError(409, 'school_not_allowed', 'Only a vice-presidency concerns a school');
  }
  if ((await tx.school.count({ where: { id: schoolId } })) === 0) {
    throw new ApiError(409, 'unknown_reference', 'This school does not exist');
  }
}

/** The same person may come back to a function that ended earlier in the year. */
async function refuseDuplicate(
  tx: Transaction,
  mandate: {
    schoolYearId: string;
    guardianId: string | null;
    function: MandateFunction;
    schoolId: string | null;
  },
  id?: string,
): Promise<void> {
  const { schoolYearId, guardianId, function: held, schoolId } = mandate;
  if (!guardianId) return;
  const same = await tx.mandate.count({
    where: {
      schoolYearId,
      guardianId,
      function: held,
      schoolId,
      ...NOT_ENDED,
      ...(id && { id: { not: id } }),
    },
  });
  if (same > 0) {
    throw new ApiError(409, 'mandate_exists', 'This person already holds this function');
  }
}

const filesOf = (photoId: string | null): ContentFiles => ({ contents: [], images: { photoId } });

async function nextPosition(
  tx: Transaction,
  schoolYearId: string,
  body: GoverningBody,
): Promise<number> {
  const { _max } = await tx.mandate.aggregate({
    where: { schoolYearId, body },
    _max: { position: true },
  });
  return (_max.position ?? 0) + 1;
}

async function recordCreation(audit: AuditRecorder, mandate: MandateRecord): Promise<void> {
  await audit.record({
    action: 'CREATE',
    objectType: 'MANDATE',
    objectId: mandate.id,
    summary: `Mandat créé : ${labelOfMandate(mandate)}`,
    // A mandate may give rights: the log must say to whom.
    changes: [{ field: 'guardianId', from: null, to: mandate.guardianId }],
  });
}

export function createMandate(
  db: Database,
  author: AuditAuthor,
  input: NewMandate,
): Promise<MandateRecord> {
  return writeMandates(db, author, async (tx, audit) => {
    const { displayConsent = false, schoolId = null, ...fields } = input;
    const { schoolYearId, guardianId, body } = fields;
    const years = await tx.schoolYear.count({ where: { id: schoolYearId } });
    const guardians = await tx.guardian.count({ where: { id: guardianId } });
    if (years === 0 || guardians === 0) {
      throw new ApiError(409, 'unknown_reference', 'This school year or person does not exist');
    }
    await refuseWrongSchool(tx, { function: input.function, schoolId });
    await refuseDuplicate(tx, { ...fields, schoolId });
    const files = filesOf(fields.photoId ?? null);
    await checkContentFiles(tx, files);

    const mandate = await tx.mandate.create({
      data: {
        ...fields,
        schoolId,
        displayConsentAt: displayConsent ? new Date() : null,
        position: await nextPosition(tx, schoolYearId, body),
      },
      include: WITH_DETAILS,
    });
    await recordUses(tx, 'MANDATE', mandate.id, files);
    await recordCreation(audit, mandate);
    return mandate;
  });
}

export function updateMandate(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<MandateSettings>,
): Promise<MandateRecord> {
  return writeMandates(db, author, async (tx, audit) => {
    const stored = await findMandate(tx, id);
    refuseIfEnded(stored);
    const before = { ...stored, displayConsent: stored.displayConsentAt !== null };
    const after = { ...before, ...input };
    const changed = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter(
      (field) => after[field] !== before[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return stored;
    }
    await refuseWrongSchool(tx, after);
    await refuseDuplicate(tx, after, id);
    const files = filesOf(after.photoId ?? null);
    await checkContentFiles(tx, files);

    const { displayConsent: _consent, ...fields } = input;
    const mandate = await tx.mandate.update({
      where: { id },
      data: {
        ...fields,
        ...(changed.includes('displayConsent') && {
          displayConsentAt: after.displayConsent ? new Date() : null,
        }),
        ...(changed.includes('body') && {
          position: await nextPosition(tx, stored.schoolYearId, after.body),
        }),
      },
      include: WITH_DETAILS,
    });
    await recordUses(tx, 'MANDATE', id, files);
    await audit.record({
      action: 'UPDATE',
      objectType: 'MANDATE',
      objectId: id,
      summary: `Mandat modifié : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map((field): AuditChange => {
        // An address or a free text may name someone.
        if (field === 'functionEmail' || field === 'notes') return { field };
        const textOf = (value: string | boolean | null) => (value === null ? null : String(value));
        return { field, from: textOf(before[field]), to: textOf(after[field]) };
      }),
    });
    return mandate;
  });
}

/** Moves a mandate by one place among those of its body that have not ended. */
export function moveMandate(
  db: Database,
  author: AuditAuthor,
  id: string,
  direction: 'up' | 'down',
): Promise<MandateRecord> {
  return writeMandates(db, author, async (tx, audit) => {
    const mandate = await findMandate(tx, id);
    refuseIfEnded(mandate);
    const isUp = direction === 'up';
    const neighbour = await tx.mandate.findFirst({
      where: {
        schoolYearId: mandate.schoolYearId,
        body: mandate.body,
        ...NOT_ENDED,
        position: isUp ? { lt: mandate.position } : { gt: mandate.position },
      },
      orderBy: { position: isUp ? 'desc' : 'asc' },
    });
    if (!neighbour) {
      audit.nothingToRecord();
      return mandate;
    }
    await tx.mandate.update({
      where: { id: neighbour.id },
      data: { position: mandate.position },
    });
    const moved = await tx.mandate.update({
      where: { id },
      data: { position: neighbour.position },
      include: WITH_DETAILS,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'MANDATE',
      objectId: id,
      summary: `Mandat ${isUp ? 'monté' : 'descendu'} d’une place`,
    });
    return moved;
  });
}

/** Now, never later: the rights it gives stop with the request. It stays in the archive. */
export function endMandate(db: Database, author: AuditAuthor, id: string): Promise<MandateRecord> {
  return writeMandates(db, author, async (tx, audit) => {
    const before = await findMandate(tx, id);
    if (before.endedAt) {
      audit.nothingToRecord();
      return before;
    }
    const mandate = await tx.mandate.update({
      where: { id },
      data: { endedAt: new Date() },
      include: WITH_DETAILS,
    });
    await audit.record({
      action: 'END',
      objectType: 'MANDATE',
      objectId: id,
      summary: `Fin du mandat : ${labelOfMandate(mandate)}`,
    });
    return mandate;
  });
}

/** For an entry error. Someone who leaves during the year did hold the function: end it. */
export function deleteMandate(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeMandates(db, author, async (tx, audit) => {
    const mandate = await findMandate(tx, id);
    await tx.mediaUse.deleteMany({ where: { contentKind: 'MANDATE', contentId: id } });
    await tx.mandate.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'MANDATE',
      objectId: id,
      summary: `Mandat supprimé : ${labelOfMandate(mandate)}`,
      changes: [{ field: 'guardianId', from: mandate.guardianId, to: null }],
    });
  });
}

/**
 * Carries the team of the previous year over to this one. Safe to repeat: whoever already has the
 * function in the new year is left alone, even if it has ended since.
 */
export function renewMandates(
  db: Database,
  author: AuditAuthor,
  schoolYearId: string,
): Promise<number> {
  return writeMandates(db, author, async (tx, audit) => {
    const year = await tx.schoolYear.findUnique({ where: { id: schoolYearId } });
    if (!year) throw new ApiError(409, 'unknown_reference', 'This school year does not exist');

    const team = await tx.mandate.findMany({
      where: {
        schoolYear: { firstYear: year.firstYear - 1 },
        guardianId: { not: null },
        ...NOT_ENDED,
      },
      orderBy: [{ body: 'asc' }, { position: 'asc' }],
    });
    let renewed = 0;
    for (const { guardianId, function: held, body, schoolId, functionEmail } of team) {
      const already = await tx.mandate.count({
        where: { schoolYearId, guardianId, function: held, schoolId },
      });
      if (already > 0) continue;
      const mandate = await tx.mandate.create({
        // Without consent nor notes: consent is asked again every year.
        data: {
          schoolYearId,
          guardianId,
          function: held,
          body,
          schoolId,
          functionEmail,
          position: await nextPosition(tx, schoolYearId, body),
        },
        include: WITH_DETAILS,
      });
      await recordCreation(audit, mandate);
      renewed += 1;
    }
    if (renewed === 0) audit.nothingToRecord();
    return renewed;
  });
}
