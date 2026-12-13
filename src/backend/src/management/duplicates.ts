import type { AuditAuthor } from '../audit/audit.js';
import type { Database } from '../db.js';
import type { DuplicateStrength } from '../generated/prisma/client.js';
import { writeFamilies } from './families.js';
import { low, nameKey, phoneKey, sameFirstName } from './normalize.js';

/**
 * Rule 14, workflow 3: records linked by an address or a phone with compatible first names, or by
 * the same first and last name; groups by transitivity. Two first names on one address are a
 * couple, not a duplicate.
 */

export type Criterion = 'EMAIL' | 'PHONE' | 'NAME';

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  familyId: string | null;
}

export interface FoundGroup {
  ids: string[];
  key: string;
  strength: DuplicateStrength;
  criteria: Criterion[];
  isAcrossFamilies: boolean;
  hasSeveralFirstNames: boolean;
}

export const keyOf = (ids: string[]) => [...ids].sort().join('-');

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The groups among these people, leaving out the pairs already judged to be two people. */
export function findGroups(people: Person[], dismissedPairs: ReadonlySet<string> = new Set()): FoundGroup[] {
  const parent = new Map(people.map(({ id }) => [id, id]));
  const root = (id: string): string => {
    let current = id;
    while (parent.get(current) !== current) current = parent.get(current) ?? current;
    parent.set(id, current);
    return current;
  };
  const edges = new Map<string, Set<Criterion>>();
  const link = (a: Person, b: Person, criterion: Criterion) => {
    const pair = pairKey(a.id, b.id);
    if (dismissedPairs.has(pair)) return;
    edges.set(pair, (edges.get(pair) ?? new Set()).add(criterion));
    parent.set(root(a.id), root(b.id));
  };

  const linkWithin = (keyFor: (person: Person) => string | null, criterion: Criterion, needsSameFirstName: boolean) => {
    const buckets = new Map<string, Person[]>();
    for (const person of people) {
      const key = keyFor(person);
      if (key) buckets.set(key, [...(buckets.get(key) ?? []), person]);
    }
    for (const bucket of buckets.values()) {
      for (const [index, a] of bucket.entries()) {
        for (const b of bucket.slice(index + 1)) {
          if (!needsSameFirstName || sameFirstName(a.firstName, b.firstName)) link(a, b, criterion);
        }
      }
    }
  };
  linkWithin(({ email }) => low(email) || null, 'EMAIL', true);
  linkWithin(({ phone }) => phoneKey(phone), 'PHONE', true);
  linkWithin(({ firstName, lastName }) => (nameKey(firstName) && nameKey(lastName) ? `${nameKey(firstName)} ${nameKey(lastName)}` : null), 'NAME', false);

  const components = new Map<string, Person[]>();
  for (const person of people) components.set(root(person.id), [...(components.get(root(person.id)) ?? []), person]);

  return [...components.values()]
    .filter((members) => members.length > 1)
    .map((members) => {
      const ids = members.map(({ id }) => id).sort();
      const criteria = new Set<Criterion>();
      for (const [pair, found] of edges) {
        const [a] = pair.split('|');
        if (a && ids.includes(a)) for (const criterion of found) criteria.add(criterion);
      }
      const firstNames = new Set(members.map(({ firstName }) => nameKey(firstName)).filter(Boolean));
      return {
        ids,
        key: keyOf(ids),
        strength: criteria.has('EMAIL') || criteria.has('PHONE') ? 'STRONG' : 'NAME_ONLY',
        criteria: (['EMAIL', 'PHONE', 'NAME'] as const).filter((criterion) => criteria.has(criterion)),
        isAcrossFamilies: new Set(members.map(({ familyId }) => familyId ?? `sans-famille-${ids[0]}`)).size > 1,
        hasSeveralFirstNames: firstNames.size > 1,
      };
    });
}

/** Strong, with one first name: merged without asking, as workflow 3 decided. */
export const isMergedAutomatically = (group: Pick<FoundGroup, 'strength' | 'hasSeveralFirstNames'>) =>
  group.strength === 'STRONG' && !group.hasSeveralFirstNames;

/**
 * Rule 15.4: the record with the most links (an account first, then mandates), then the most
 * fields filled, then the oldest.
 */
export async function proposedKeep(db: Pick<Database, 'guardian'>, ids: string[]): Promise<string | null> {
  const people = await db.guardian.findMany({
    where: { id: { in: ids } },
    include: { account: { select: { id: true } }, _count: { select: { mandates: true } } },
  });
  const filled = (person: (typeof people)[number]) =>
    [person.firstName, person.lastName, person.email, person.phone, person.occupation, person.careersForum].filter(Boolean).length;
  people.sort(
    (a, b) =>
      Number(Boolean(b.account)) - Number(Boolean(a.account)) ||
      b._count.mandates - a._count.mandates ||
      filled(b) - filled(a) ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
  return people[0]?.id ?? null;
}

/**
 * Looks for duplicates among every person, and records the new groups. A group already decided is
 * not proposed again; a pair dismissed is never linked again. Groups waiting that are no longer
 * found, their records changed or gone, are removed. Returns the groups to merge without asking.
 */
export async function detectDuplicates(db: Database, author: AuditAuthor): Promise<{ created: number; automatic: string[] }> {
  return writeFamilies(db, author, async (tx, audit) => {
    const people = await tx.guardian.findMany({
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, familyId: true },
    });
    const decided = await tx.duplicateGroup.findMany({ select: { key: true, state: true, guardianIds: true } });
    const dismissedPairs = new Set(
      decided
        .filter(({ state }) => state === 'DISMISSED')
        .flatMap(({ guardianIds }) => guardianIds.flatMap((a, index) => guardianIds.slice(index + 1).map((b) => pairKey(a, b)))),
    );
    const found = findGroups(people, dismissedPairs);
    const known = new Set(decided.map(({ key }) => key));
    const stale = await tx.duplicateGroup.deleteMany({ where: { state: 'PENDING', key: { notIn: found.map(({ key }) => key) } } });

    const automatic: string[] = [];
    let created = 0;
    for (const group of found.filter(({ key }) => !known.has(key))) {
      const { id } = await tx.duplicateGroup.create({
        data: {
          key: group.key,
          guardianIds: group.ids,
          strength: group.strength,
          criteria: group.criteria,
          isAcrossFamilies: group.isAcrossFamilies,
          hasSeveralFirstNames: group.hasSeveralFirstNames,
          proposedKeepId: await proposedKeep(tx, group.ids),
        },
        select: { id: true },
      });
      created += 1;
      if (isMergedAutomatically(group)) automatic.push(id);
    }
    if (created > 0 || stale.count > 0) {
      await audit.record({
        action: 'CREATE',
        objectType: 'DUPLICATE_GROUP',
        objectId: 'detection',
        summary: `Recherche de doublons : ${created} groupe(s) trouvé(s), ${stale.count} retiré(s)`,
      });
    } else {
      audit.nothingToRecord();
    }
    return { created, automatic };
  });
}
