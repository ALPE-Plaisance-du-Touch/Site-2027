import {
  writeWithAudit,
  type AuditAuthor,
  type AuditChange,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import { isStillReferenced, type Database } from '../db.js';
import { ApiError } from '../errors.js';
import { Prisma, type SchoolType } from '../generated/prisma/client.js';
import { checkContentFiles, recordUses, type ContentFiles } from '../content/publication.js';
import type { RichContent } from '../content/rich-content.js';

// Any constant, as long as nothing else locks with it.
const SCHOOLS_LOCK = 2027_02;

/** What each type may be attached to. */
const ATTACHED_TO: Record<SchoolType, SchoolType | null> = {
  NURSERY: 'MIDDLE',
  ELEMENTARY: 'MIDDLE',
  PRIMARY: 'MIDDLE',
  MIDDLE: 'HIGH',
  HIGH: null,
};

/** Every field a person fills in, and how the audit log names it. */
const FIELDS = {
  shortName: 'nom court',
  fullName: 'nom complet',
  slug: 'adresse de la page',
  type: 'type',
  town: 'commune',
  active: 'état',
  attachedToId: 'établissement de rattachement',
  helloAssoLabel: 'libellé HelloAsso',
  postalAddress: 'adresse postale',
  phone: 'téléphone',
  email: 'adresse e-mail',
  website: 'site web',
  headName: 'direction',
  hours: 'horaires',
  size: 'effectifs',
  photoId: 'photo',
  information: 'informations complémentaires',
} as const;

/** Values the log may keep. The others name someone, or are free text that could. */
const LOGGED_VALUES: ReadonlySet<string> = new Set<keyof SchoolInput>([
  'shortName',
  'fullName',
  'slug',
  'type',
  'town',
  'active',
  'attachedToId',
  'helloAssoLabel',
  'photoId',
]);

export const WITH_ATTACHMENT = {
  attachedTo: { select: { id: true, shortName: true } },
} as const;
export type SchoolRecord = Prisma.SchoolGetPayload<{ include: typeof WITH_ATTACHMENT }>;

export interface SchoolInput {
  shortName: string;
  fullName: string;
  slug: string;
  type: SchoolType;
  town: string;
  active: boolean;
  attachedToId: string | null;
  helloAssoLabel: string | null;
  postalAddress: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  headName: string | null;
  hours: string | null;
  size: string | null;
  photoId: string | null;
  /** Rich content, already checked. */
  information: RichContent | null;
}

export type NewSchool = Partial<SchoolInput> &
  Pick<SchoolInput, 'shortName' | 'fullName' | 'slug' | 'type' | 'town'>;

/** The types a list of this type shows: a primary school is both a nursery and an elementary. */
export function typesListedAs(type: SchoolType): SchoolType[] {
  return type === 'NURSERY' || type === 'ELEMENTARY' ? [type, 'PRIMARY'] : [type];
}

const filesOf = ({ photoId, information }: Pick<SchoolInput, 'photoId' | 'information'>): ContentFiles => ({
  contents: information ? [information] : [],
  images: { photoId },
});

/** The information to write, if it is given. */
function dataOf<Input extends { information?: RichContent | null }>(input: Input) {
  const { information, ...fields } = input;
  if (information === undefined) return fields;
  return {
    ...fields,
    information:
      information === null ? Prisma.DbNull : (information as unknown as Prisma.InputJsonValue),
  };
}

/** One write at a time: an attachment depends on the type of two schools. */
function writeSchools<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SCHOOLS_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

async function findSchool(tx: Transaction, id: string): Promise<SchoolRecord> {
  const school = await tx.school.findUnique({ where: { id }, include: WITH_ATTACHMENT });
  if (!school) throw new ApiError(404, 'not_found', 'School not found');
  return school;
}

async function refuseWrongAttachment(
  tx: Transaction,
  { type, attachedToId }: Pick<SchoolInput, 'type' | 'attachedToId'>,
): Promise<void> {
  if (!attachedToId) return;
  const target = await tx.school.findUnique({ where: { id: attachedToId } });
  if (!target || target.type !== ATTACHED_TO[type]) {
    throw new ApiError(
      409,
      'invalid_attachment',
      'A school is attached to a middle school, and a middle school to a high school',
    );
  }
}

async function refuseIfTaken(
  tx: Transaction,
  { slug, helloAssoLabel }: Pick<SchoolInput, 'slug' | 'helloAssoLabel'>,
  id?: string,
): Promise<void> {
  // Every write holds the lock, so nothing can take the value after this check.
  const others = id ? { id: { not: id } } : {};
  if ((await tx.school.count({ where: { ...others, slug } })) > 0) {
    throw new ApiError(409, 'slug_taken', 'Another school uses this address');
  }
  if (helloAssoLabel && (await tx.school.count({ where: { ...others, helloAssoLabel } })) > 0) {
    throw new ApiError(409, 'label_taken', 'Another school uses this HelloAsso label');
  }
}

export function createSchool(
  db: Database,
  author: AuditAuthor,
  input: NewSchool,
): Promise<SchoolRecord> {
  return writeSchools(db, author, async (tx, audit) => {
    const { attachedToId = null, helloAssoLabel = null } = input;
    await refuseWrongAttachment(tx, { type: input.type, attachedToId });
    await refuseIfTaken(tx, { slug: input.slug, helloAssoLabel });
    const files = filesOf({ photoId: input.photoId ?? null, information: input.information ?? null });
    await checkContentFiles(tx, files);
    const school = await tx.school.create({
      data: dataOf(input),
      include: WITH_ATTACHMENT,
    });
    await recordUses(tx, 'SCHOOL', school.id, files);
    await audit.record({
      action: 'CREATE',
      objectType: 'SCHOOL',
      objectId: school.id,
      summary: 'Établissement créé',
    });
    return school;
  });
}

export function updateSchool(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<SchoolInput>,
): Promise<SchoolRecord> {
  return writeSchools(db, author, async (tx, audit) => {
    const before = await findSchool(tx, id);
    const current = { ...before, information: before.information as unknown as RichContent | null };
    const after = { ...current, ...input };
    const changed = (Object.keys(FIELDS) as (keyof SchoolInput)[]).filter((field) =>
      field === 'information'
        ? JSON.stringify(after.information) !== JSON.stringify(current.information)
        : after[field] !== current[field],
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    await refuseWrongAttachment(tx, after);
    if (after.type !== before.type && (await tx.school.count({ where: { attachedToId: id } })) > 0) {
      throw new ApiError(
        409,
        'has_attached_schools',
        'Detach the schools attached to this one before changing its type',
      );
    }
    await refuseIfTaken(tx, after, id);
    const files = filesOf(after);
    await checkContentFiles(tx, files);

    const school = await tx.school.update({
      where: { id },
      data: dataOf(input),
      include: WITH_ATTACHMENT,
    });
    await recordUses(tx, 'SCHOOL', id, files);
    const textOf = (value: unknown) => (value === null ? null : String(value));
    await audit.record({
      action: 'UPDATE',
      objectType: 'SCHOOL',
      objectId: id,
      summary: `Établissement modifié : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: textOf(current[field]), to: textOf(after[field]) }
            : { field },
      ),
    });
    return school;
  });
}

/** For an entry error. A school that something refers to is made inactive instead. */
export async function deleteSchool(
  db: Database,
  author: AuditAuthor,
  id: string,
): Promise<void> {
  await writeSchools(db, author, async (tx, audit) => {
    const { shortName } = await findSchool(tx, id);
    await tx.mediaUse.deleteMany({ where: { contentKind: 'SCHOOL', contentId: id } });
    await tx.school.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'SCHOOL',
      objectId: id,
      summary: `Établissement « ${shortName} » supprimé`,
    });
  }).catch((error: unknown) => {
    if (!isStillReferenced(error)) throw error;
    throw new ApiError(409, 'school_in_use', 'Something refers to this school');
  });
}
