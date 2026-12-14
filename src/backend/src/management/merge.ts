import { writeWithAudit, type AuditAuthor, type Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { daily, type Job } from '../jobs/jobs.js';
import type { GuardianRank, Prisma } from '../generated/prisma/client.js';
import { currentFirstYear, membershipFirstYear } from '../reference/school-years.js';
import { FAMILY_MANAGERS, RANKS, writeFamilies } from './families.js';
import { detectDuplicates, findGroups, keyOf } from './duplicates.js';
import { COUNTED } from './member-quality.js';
import { nameKey } from './normalize.js';
import { notifyDouble, type MembershipServices } from './memberships.js';

/** Who decides on duplicates: those who manage families. */
export const DUPLICATE_DECIDERS = FAMILY_MANAGERS;

/** The fields a kept record takes from the others when its own is empty. */
const FILLED = ['firstName', 'lastName', 'email', 'phone', 'occupation', 'careersForum', 'channelInvitedAt'] as const;

/** For tests only: runs inside the transaction, after the links have moved. */
export interface MergeProbe {
  afterLinksMoved?: () => Promise<void>;
}

/** A merge that cannot be made: the reason goes on the group, worded for the back-office. */
class MergeRefusal extends ApiError {
  constructor(code: string, readonly reason: string) {
    super(409, code, reason);
  }
}

/** Rule 15.7: the family that joined this year, then the one with the most memberships, then the oldest. */
async function familyToKeep(tx: Transaction, ids: string[], now: Date): Promise<string | null> {
  if (ids.length === 0) return null;
  const years = [currentFirstYear(now), membershipFirstYear(now)];
  const families = await tx.family.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      createdAt: true,
      memberships: { select: { status: true, schoolYear: { select: { firstYear: true } } } },
    },
  });
  const joinedNow = (family: (typeof families)[number]) =>
    family.memberships.some(({ status, schoolYear }) => COUNTED.includes(status) && years.includes(schoolYear.firstYear));
  families.sort(
    (a, b) =>
      Number(joinedNow(b)) - Number(joinedNow(a)) ||
      b.memberships.length - a.memberships.length ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
  return families[0]?.id ?? null;
}

/**
 * Rule 15: one record kept, its empty fields filled from the others; every link moved to it, its
 * account included; the families of the group made one, with their parents, children, memberships
 * and notes. All or nothing: one transaction. Refused when two records hold an account, or when
 * the family kept would have more than two parents.
 */
export async function mergeGroup(
  services: MembershipServices,
  author: AuditAuthor,
  groupId: string,
  chosenKeepId?: string,
  probe: MergeProbe = {},
): Promise<void> {
  const now = new Date();
  let touched: { familyId: string; schoolYearId: string }[] = [];
  try {
    touched = await writeFamilies(services.db, author, async (tx, audit, _isAdmin, accountId) => {
      const group = await tx.duplicateGroup.findUnique({ where: { id: groupId } });
      if (!group) throw new ApiError(404, 'not_found', 'Duplicate group not found');
      if (group.state === 'MERGED' || group.state === 'DISMISSED') throw new ApiError(409, 'already_decided', 'This group was already decided');

      const people = await tx.guardian.findMany({
        where: { id: { in: group.guardianIds } },
        include: { account: { select: { id: true } } },
      });
      if (people.length < 2) throw new MergeRefusal('nothing_to_merge', 'Moins de deux fiches existent encore : rien à fusionner.');
      const keepId = chosenKeepId ?? group.proposedKeepId ?? people[0]?.id;
      const kept = people.find(({ id }) => id === keepId);
      if (!kept) throw new ApiError(400, 'not_in_group', 'The record to keep is not in this group');
      const others = people.filter(({ id }) => id !== kept.id);
      const dismissed = await tx.duplicateGroup.findMany({
        where: { state: 'DISMISSED', guardianIds: { hasSome: group.guardianIds } },
        select: { guardianIds: true },
      });
      if (dismissed.some(({ guardianIds }) => guardianIds.filter((id) => group.guardianIds.includes(id)).length > 1)) {
        throw new MergeRefusal('dismissed_pair', 'Deux de ces fiches ont été jugées différentes : fusionnez à la main celles qui le sont.');
      }
      const withAccount = people.filter(({ account }) => account);
      if (withAccount.length > 1) {
        throw new MergeRefusal('two_accounts', 'Deux fiches sont liées à un compte : un admin technique doit d’abord en délier une.');
      }

      const familyIds = [...new Set(people.map(({ familyId }) => familyId).filter((id): id is string => id !== null))];
      const familyId = await familyToKeep(tx, familyIds, now);
      const removedFamilies = familyIds.filter((id) => id !== familyId);
      const parents = familyId
        ? await tx.guardian.findMany({ where: { familyId: { in: familyIds }, id: { notIn: others.map(({ id }) => id) } }, orderBy: [{ rank: 'asc' }, { createdAt: 'asc' }] })
        : [];
      const keptParents = familyId && !parents.some(({ id }) => id === kept.id) ? [...parents, kept] : parents;
      if (keptParents.length > RANKS.length) {
        throw new MergeRefusal('family_full', 'La famille gardée aurait plus de deux parents : fusionnez à la main.');
      }

      // The kept record, completed.
      const completion: Partial<Record<(typeof FILLED)[number], unknown>> = {};
      for (const field of FILLED) {
        if (kept[field] !== null && kept[field] !== '') continue;
        const value = others.map((other) => other[field]).find((each) => each !== null && each !== '');
        if (value !== undefined) completion[field] = value;
      }

      // Links of the records removed.
      const removedIds = others.map(({ id }) => id);
      await tx.mandate.updateMany({ where: { guardianId: { in: removedIds } }, data: { guardianId: kept.id } });
      await tx.proposedChange.updateMany({ where: { guardianId: { in: removedIds } }, data: { guardianId: kept.id } });
      await tx.candidate.updateMany({ where: { guardianId: { in: removedIds } }, data: { guardianId: kept.id } });
      await tx.channelRequest.updateMany({ where: { guardianId: { in: removedIds } }, data: { guardianId: kept.id } });
      await tx.channelGap.updateMany({ where: { guardianId: { in: removedIds } }, data: { guardianId: kept.id } });
      // Attendance moves too, as decided for the site; an event both records came to counts once.
      const attended = await tx.attendance.findMany({ where: { guardianId: { in: removedIds } }, select: { eventId: true } });
      await tx.attendance.createMany({ data: attended.map(({ eventId }) => ({ eventId, guardianId: kept.id })), skipDuplicates: true });
      await tx.attendance.deleteMany({ where: { guardianId: { in: removedIds } } });
      const account = others.find(({ account: linked }) => linked)?.account;
      await tx.guardian.updateMany({ where: { id: { in: removedIds } }, data: { familyId: null, rank: null } });
      if (account) {
        await tx.user.update({ where: { id: account.id }, data: { guardianId: null } });
        await tx.user.update({ where: { id: account.id }, data: { guardianId: kept.id } });
      }

      if (familyId) {
        // Parents placed again: ranks are unique within a family.
        await tx.guardian.updateMany({ where: { id: { in: keptParents.map(({ id }) => id) } }, data: { familyId: null, rank: null } });
        for (const [index, parent] of keptParents.entries()) {
          await tx.guardian.update({ where: { id: parent.id }, data: { familyId, rank: RANKS[index] as GuardianRank } });
        }
        await moveChildren(tx, familyId, removedFamilies);
        await tx.membership.updateMany({ where: { familyId: { in: removedFamilies } }, data: { familyId } });
        const notes = await tx.family.findMany({ where: { id: { in: [familyId, ...removedFamilies] } }, select: { id: true, notes: true } });
        const joined = [familyId, ...removedFamilies]
          .map((id) => notes.find((family) => family.id === id)?.notes)
          .filter(Boolean)
          .join('\n\n');
        await tx.family.update({ where: { id: familyId }, data: { notes: joined || null } });
      }
      await probe.afterLinksMoved?.();

      await tx.guardian.deleteMany({ where: { id: { in: removedIds } } });
      if (Object.keys(completion).length > 0) {
        await tx.guardian.update({ where: { id: kept.id }, data: completion as Prisma.GuardianUpdateInput });
      }
      if (removedFamilies.length > 0) await tx.family.deleteMany({ where: { id: { in: removedFamilies } } });

      const result = [
        `Fiche gardée : ${kept.id}`,
        `fiches supprimées : ${removedIds.join(', ')}`,
        ...(familyId ? [`famille gardée : ${familyId}`] : []),
        ...(removedFamilies.length > 0 ? [`familles supprimées : ${removedFamilies.join(', ')}`] : []),
      ].join(' ; ');
      await tx.duplicateGroup.update({
        where: { id: groupId },
        data: { state: 'MERGED', decidedAt: now, decidedById: accountId, result: `${result}.` },
      });
      for (const id of removedIds) {
        await audit.record({ action: 'DELETE', objectType: 'GUARDIAN', objectId: id, summary: `Fiche fusionnée dans ${kept.id}` });
      }
      for (const id of removedFamilies) {
        await audit.record({ action: 'DELETE', objectType: 'FAMILY', objectId: id, summary: `Famille fusionnée dans ${familyId}` });
      }
      await audit.record({
        action: 'UPDATE',
        objectType: 'DUPLICATE_GROUP',
        objectId: groupId,
        summary: `Doublons fusionnés : ${[kept.id, ...removedIds].join(', ')}`,
        changes: Object.keys(completion).map((field) => ({ field })),
      });
      return familyId ? (await tx.membership.findMany({ where: { familyId }, select: { familyId: true, schoolYearId: true } })) : [];
    });
  } catch (error) {
    if (error instanceof MergeRefusal) await recordFailure(services.db, groupId, error.reason);
    throw error;
  }
  const years = new Set<string>();
  for (const { familyId, schoolYearId } of touched) {
    if (years.has(schoolYearId)) continue;
    years.add(schoolYearId);
    await notifyDouble(services, familyId, schoolYearId);
  }
}

/** The children of the families removed, after the kept family's, unless it has the same one. */
async function moveChildren(tx: Transaction, familyId: string, removedFamilies: string[]) {
  if (removedFamilies.length === 0) return;
  const kept = await tx.child.findMany({ where: { familyId }, orderBy: { rank: 'asc' } });
  const moving = await tx.child.findMany({ where: { familyId: { in: removedFamilies } }, orderBy: [{ familyId: 'asc' }, { rank: 'asc' }] });
  const sameChild = (a: (typeof kept)[number], b: (typeof kept)[number]) =>
    a.schoolId === b.schoolId && a.otherSchool === b.otherSchool && a.level === b.level;
  let rank = kept.reduce((highest, child) => Math.max(highest, child.rank), 0);
  for (const child of moving) {
    if (kept.some((each) => sameChild(each, child))) {
      await tx.child.delete({ where: { id: child.id } });
      continue;
    }
    rank += 1;
    await tx.child.update({ where: { id: child.id }, data: { familyId, rank } });
    kept.push({ ...child, familyId, rank });
  }
}

async function recordFailure(db: Database, groupId: string, reason: string) {
  await writeWithAudit(db, { type: 'SYSTEM' }, async (tx, audit) => {
    await tx.duplicateGroup.updateMany({ where: { id: groupId, state: { in: ['PENDING', 'FAILED'] } }, data: { state: 'FAILED', result: reason } });
    audit.nothingToRecord();
  });
}

/** « Ne pas fusionner »: these records are never proposed again together. */
export function dismissGroup(db: Database, author: AuditAuthor, groupId: string): Promise<void> {
  return writeFamilies(db, author, async (tx, audit, _isAdmin, accountId) => {
    const group = await tx.duplicateGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new ApiError(404, 'not_found', 'Duplicate group not found');
    if (group.state === 'MERGED' || group.state === 'DISMISSED') throw new ApiError(409, 'already_decided', 'This group was already decided');
    await tx.duplicateGroup.update({ where: { id: groupId }, data: { state: 'DISMISSED', decidedAt: new Date(), decidedById: accountId } });
    await audit.record({ action: 'UPDATE', objectType: 'DUPLICATE_GROUP', objectId: groupId, summary: 'Doublons écartés : personnes différentes' });
  });
}


/**
 * A « Ne pas fusionner » decided in the former tool: these records are stored as a group judged
 * different, described as the detection would, so that it never links them again. Recording it
 * twice changes nothing; a group already merged or waiting is decided by a person, not here.
 */
export function recordDismissed(db: Database, author: AuditAuthor, guardianIds: string[]): Promise<{ id: string; created: boolean }> {
  return writeFamilies(db, author, async (tx, audit, _isAdmin, accountId) => {
    const ids = [...new Set(guardianIds)].sort();
    if (ids.length < 2) throw new ApiError(400, 'too_few_records', 'guardianIds: two different records at least');
    const people = await tx.guardian.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, familyId: true },
    });
    if (people.length !== ids.length) throw new ApiError(400, 'unknown_guardian', 'A record named does not exist');

    const key = keyOf(ids);
    const known = await tx.duplicateGroup.findUnique({ where: { key }, select: { id: true, state: true } });
    if (known?.state === 'DISMISSED') {
      audit.nothingToRecord();
      return { id: known.id, created: false };
    }
    if (known) throw new ApiError(409, 'already_decided', 'These records already form a group: decide it in the back-office');

    // One group covering them all, as the detection finds it, or a link by name alone.
    const found = findGroups(people).find((group) => group.key === key);
    const firstNames = new Set(people.map(({ firstName }) => nameKey(firstName)).filter(Boolean));
    const { id } = await tx.duplicateGroup.create({
      data: {
        key,
        guardianIds: ids,
        strength: found?.strength ?? 'NAME_ONLY',
        criteria: found?.criteria ?? [],
        isAcrossFamilies: found?.isAcrossFamilies ?? new Set(people.map(({ familyId, id: own }) => familyId ?? `sans-famille-${own}`)).size > 1,
        hasSeveralFirstNames: found?.hasSeveralFirstNames ?? firstNames.size > 1,
        state: 'DISMISSED',
        decidedAt: new Date(),
        decidedById: accountId,
      },
      select: { id: true },
    });
    await audit.record({ action: 'CREATE', objectType: 'DUPLICATE_GROUP', objectId: id, summary: 'Doublons écartés repris de l’ancien outil : personnes différentes' });
    return { id, created: true };
  });
}

/**
 * Looks for duplicates, then merges the strong groups of one first name, as workflow 3 decided.
 * A merge refused leaves its group failed, with the reason, for a person to decide.
 */
export async function detectAndMerge(services: MembershipServices, author: AuditAuthor) {
  const { created, automatic } = await detectDuplicates(services.db, author);
  let merged = 0;
  for (const groupId of automatic) {
    try {
      await mergeGroup(services, { type: 'SYSTEM' }, groupId);
      merged += 1;
    } catch (error) {
      if (!(error instanceof MergeRefusal)) throw error;
    }
  }
  return { created, merged, failed: automatic.length - merged };
}

/** Every day: new duplicates found, the obvious ones merged. */
export function duplicatesJob(services: MembershipServices): Job {
  return {
    name: 'duplicates',
    periodOf: daily,
    async run() {
      return { status: 'SUCCEEDED', summary: await detectAndMerge(services, { type: 'SYSTEM' }) };
    },
  };
}
