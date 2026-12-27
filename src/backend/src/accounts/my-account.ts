import { writeWithAudit, type AuditAuthor, type AuditRecorder, type Transaction } from '../audit/audit.js';
import { requireStillAllowed, stillActingAccount } from '../auth/access.js';
import type { SignedInAccount } from '../auth/session.js';
import { insertFile, type CleanedFile } from '../content/media.js';
import { replaceMediaUses } from '../content/media-uses.js';
import { filesOf } from '../content/public.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PEOPLE_LOCK } from '../reference/guardians.js';
import { NOT_ENDED } from '../reference/in-force.js';
import { currentFirstYear, labelOfYear } from '../reference/school-years.js';
import { closeSessions, updateAccount, writeAccounts } from './accounts.js';

/**
 * « Mon compte »: what a signed-in person reads and decides about themselves. Their role, their
 * address and their mandates stay in the hands of the association.
 */

/**
 * How the library names a portrait sent from here. It tells which files to erase once no mandate
 * shows them: an image an editor chose from the library stays there.
 */
const PORTRAIT_NAME = 'portrait-equipe.jpg';
const PORTRAIT_ALT_TEXT = 'Portrait d’un membre de l’équipe';

/** The mandates a person can still decide about: of this year, or already entered for the next. */
const openMandates = (guardianId: string): Prisma.MandateWhereInput => ({
  guardianId,
  ...NOT_ENDED,
  schoolYear: { firstYear: { gte: currentFirstYear() } },
});

async function portraitOf(db: Database, guardianId: string | null) {
  const mandates = guardianId
    ? await db.mandate.findMany({
        where: openMandates(guardianId),
        orderBy: [{ schoolYear: { firstYear: 'asc' } }, { body: 'asc' }, { position: 'asc' }],
        select: {
          id: true,
          function: true,
          body: true,
          displayConsentAt: true,
          photoId: true,
          school: { select: { shortName: true } },
          schoolYear: { select: { firstYear: true } },
        },
      })
    : [];
  const photoId = mandates.find((mandate) => mandate.photoId)?.photoId ?? null;
  const files = await filesOf(db, [], [photoId]);
  return { mandates, photo: (photoId && files[photoId]) || null };
}

export async function readMyAccount(db: Database, account: SignedInAccount) {
  const [{ mandates, photo }, { lastLoginAt }, schools] = await Promise.all([
    portraitOf(db, account.guardianId),
    db.user.findUniqueOrThrow({ where: { id: account.id }, select: { lastLoginAt: true } }),
    db.school.findMany({
      where: { id: { in: account.headOfListSchoolIds } },
      orderBy: { shortName: 'asc' },
      select: { id: true, shortName: true },
    }),
  ]);
  return {
    name: account.name,
    email: account.email,
    role: account.role,
    lastLoginAt: lastLoginAt?.toISOString() ?? null,
    hasFamily: account.familyId !== null,
    isBureauMember: account.isBureauMember,
    isTreasurer: account.isTreasurer,
    headOfListSchools: schools,
    mandates: mandates.map(({ displayConsentAt, photoId: _photo, school, schoolYear, ...mandate }) => ({
      ...mandate,
      school: school?.shortName ?? null,
      schoolYear: labelOfYear(schoolYear.firstYear),
      isCurrent: schoolYear.firstYear === currentFirstYear(),
      displayConsent: displayConsentAt !== null,
    })),
    photo,
  };
}

export function renameMyAccount(db: Database, author: AuditAuthor, id: string, name: string) {
  return updateAccount(db, author, id, { name });
}

/** Everywhere, the session that asks included. API tokens are revoked on their own screen. */
export function signOutEverywhere(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeAccounts(db, author, async (tx, audit) => {
    const account = await tx.user.findUniqueOrThrow({ where: { id }, select: { id: true, email: true } });
    await closeSessions(tx, account);
    await audit.record({
      action: 'SIGN_OUT',
      objectType: 'ACCOUNT',
      objectId: id,
      summary: 'Déconnexion de tous les appareils',
    });
  });
}

/** One at a time with every write on people: the link and the mandates are read under the lock. */
function writePeople<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PEOPLE_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

/** The person behind the account acting, as linked at this moment. */
async function myGuardian(tx: Transaction, author: AuditAuthor): Promise<string | null> {
  const account = await stillActingAccount(tx, author);
  if (!account) throw new ApiError(403, 'forbidden', 'Not allowed for this account');
  return account.guardianId;
}

/** The consent belongs to the person: it can be given or taken back here at any time. */
export function setMyDisplayConsent(
  db: Database,
  author: AuditAuthor,
  mandateId: string,
  displayConsent: boolean,
): Promise<void> {
  return writePeople(db, author, async (tx, audit) => {
    const guardianId = await myGuardian(tx, author);
    // Someone else's mandate answers as one that does not exist.
    const mandate = guardianId
      ? await tx.mandate.findFirst({ where: { ...openMandates(guardianId), id: mandateId } })
      : null;
    if (!mandate) throw new ApiError(404, 'not_found', 'Mandate not found');
    const before = mandate.displayConsentAt !== null;
    if (before === displayConsent) {
      audit.nothingToRecord();
      return;
    }
    await tx.mandate.update({
      where: { id: mandateId },
      data: { displayConsentAt: displayConsent ? new Date() : null },
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'MANDATE',
      objectId: mandateId,
      summary: 'Mandat modifié : accord d’affichage',
      changes: [{ field: 'displayConsent', from: String(before), to: String(displayConsent) }],
    });
  });
}

/** Puts a portrait on every open mandate of a person, or takes it off, and erases the former one. */
async function replacePortrait(
  tx: Transaction,
  audit: AuditRecorder,
  author: AuditAuthor,
  guardianId: string | null,
  file: CleanedFile | null,
  isOwn: boolean,
): Promise<void> {
  const mandates = guardianId
    ? await tx.mandate.findMany({ where: openMandates(guardianId), select: { id: true, photoId: true } })
    : [];
  // Without a mandate, no page shows it: a photo with no purpose is not kept.
  if (mandates.length === 0) throw new ApiError(409, 'no_mandate', 'This person holds no mandate this year');

  const photoId = file
    ? (
        await insertFile(tx, audit, author, file, {
          fileName: PORTRAIT_NAME,
          altText: PORTRAIT_ALT_TEXT,
          peopleConsent: isOwn,
        })
      ).id
    : null;
  const changed = mandates.filter((mandate) => mandate.photoId !== photoId);
  if (changed.length === 0) {
    audit.nothingToRecord();
    return;
  }
  for (const mandate of changed) {
    await tx.mandate.update({ where: { id: mandate.id }, data: { photoId } });
    await replaceMediaUses(tx, 'MANDATE', mandate.id, photoId ? [photoId] : []);
    await audit.record({
      action: 'UPDATE',
      objectType: 'MANDATE',
      objectId: mandate.id,
      summary: 'Mandat modifié : photo',
      changes: [{ field: 'photoId', from: mandate.photoId, to: photoId }],
    });
  }
  await eraseUnusedPortraits(tx, audit, { id: { in: changed.flatMap((mandate) => mandate.photoId ?? []) } });
}

async function eraseUnusedPortraits(tx: Transaction, audit: AuditRecorder, among: Prisma.MediaWhereInput): Promise<number> {
  const unused = await tx.media.findMany({
    where: { ...among, fileName: PORTRAIT_NAME, uses: { none: {} } },
    select: { id: true },
  });
  for (const { id } of unused) {
    await tx.media.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'MEDIA',
      objectId: id,
      summary: 'Fichier supprimé de la médiathèque',
    });
  }
  return unused.length;
}

/** Erases the portraits sent from here whose mandate is over, ended or gone: no page shows them. */
export function eraseFormerPortraits(db: Database, author: AuditAuthor, now: Date): Promise<number> {
  return writePeople(db, author, async (tx, audit) => {
    audit.nothingToRecord();
    const portraits = await tx.media.findMany({ where: { fileName: PORTRAIT_NAME }, select: { id: true } });
    const over = await tx.mandate.findMany({
      where: {
        photoId: { in: portraits.map(({ id }) => id) },
        OR: [
          { guardianId: null },
          { endedAt: { not: null } },
          { schoolYear: { firstYear: { lt: currentFirstYear(now) } } },
        ],
      },
      select: { id: true },
    });
    for (const { id } of over) {
      await tx.mandate.update({ where: { id }, data: { photoId: null } });
      await replaceMediaUses(tx, 'MANDATE', id, []);
    }
    return eraseUnusedPortraits(tx, audit, {});
  });
}

/** Without approval: the person decides about their own face. */
export function setMyPhoto(db: Database, author: AuditAuthor, file: CleanedFile | null): Promise<void> {
  return writePeople(db, author, async (tx, audit) =>
    replacePortrait(tx, audit, author, await myGuardian(tx, author), file, true),
  );
}

async function guardianOf(db: Database | Transaction, accountId: string): Promise<string | null> {
  const account = await db.user.findUnique({ where: { id: accountId }, select: { guardianId: true } });
  if (!account) throw new ApiError(404, 'not_found', 'Account not found');
  return account.guardianId;
}

/** An administrator corrects the photo of someone else. */
export function setPhotoOf(
  db: Database,
  author: AuditAuthor,
  accountId: string,
  file: CleanedFile | null,
): Promise<void> {
  return writePeople(db, author, async (tx, audit) => {
    await requireStillAllowed(tx, author, 'ADMIN');
    await replacePortrait(tx, audit, author, await guardianOf(tx, accountId), file, false);
  });
}

export async function readPhotoOf(db: Database, accountId: string) {
  const { mandates, photo } = await portraitOf(db, await guardianOf(db, accountId));
  return { hasMandate: mandates.length > 0, photo };
}
