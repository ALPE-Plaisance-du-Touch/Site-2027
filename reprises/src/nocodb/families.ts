import { importRows } from '../journal.ts';
import {
  byId,
  choice,
  groupBy,
  isRecent,
  isYearKept,
  NO_NAME,
  PAST_RETENTION,
  yearLookup,
  type Context,
} from './context.ts';
import { cents, checked, day, email, instant, link, links, phone, text, type NocoDb, type Row } from './read.ts';

const MAX_PARENTS = 2;
const MAX_NAME = 80;
const MAX_LINE = 120;

const FORUM = {
  'À contacter': 'TO_CONTACT',
  Contacté: 'CONTACTED',
  Intervient: 'SPEAKS',
  'Ne souhaite pas': 'DECLINED',
} as const;
const STATUS = { Validée: 'VALIDATED', 'En attente': 'PENDING', Remboursée: 'REFUNDED', Annulée: 'CANCELLED' } as const;
const MEANS = { CB: 'CARD', Chèque: 'CHEQUE', Espèces: 'CASH' } as const;
const ORIGIN = { HelloAsso: 'HELLOASSO', WordPress: 'WORDPRESS', 'Saisie manuelle': 'MANUAL' } as const;

export interface People {
  families: Row[];
  /** The parents of the families kept, two at most each, parent 1 first. */
  parents: Row[];
  /** People kept without a family: mandates, lists, or a third parent. */
  alone: Row[];
}

/**
 * Who is still kept, by the rules of the site's own retention: a family three years after its last
 * year, its parents with it unless one still serves, and anyone else three years after their last
 * mandate.
 */
export function selectPeople(source: NocoDb, now: Date): People {
  const yearOf = yearLookup(source);
  const memberships = groupBy(source.memberships, 'Famille');
  const mandates = groupBy(source.mandates, 'Responsable');
  const candidacies = groupBy(source.candidates, 'Responsable');
  const lists = byId(source, 'lists');
  const known = (years: (number | null | undefined)[]) => years.filter((year): year is number => typeof year === 'number');

  const families = source.families.filter((family) => {
    const years = known((memberships.get(family.id) ?? []).map(yearOf));
    return years.length > 0 ? years.some((year) => isYearKept(year, now)) : isRecent(family, now);
  });
  const keptFamilies = new Set(families.map(({ id }) => id));

  const mandateYears = (person: Row) => known((mandates.get(person.id) ?? []).map(yearOf));
  const listYears = (person: Row) =>
    known(
      (candidacies.get(person.id) ?? []).map((row) => {
        const list = lists.get(link(row, 'Liste') ?? '');
        return list && yearOf(list);
      }),
    );
  const isServing = (person: Row) =>
    [...mandateYears(person), ...listYears(person)].some((year) => isYearKept(year, now));

  const parents: Row[] = [];
  const alone: Row[] = [];
  const places = new Map<string, number>();
  for (const person of source.people) {
    const family = link(person, 'Famille');
    if (family && keptFamilies.has(family)) {
      const rank = (places.get(family) ?? 0) + 1;
      places.set(family, rank);
      (rank <= MAX_PARENTS ? parents : alone).push(person);
    } else if (isServing(person) || (!family && mandateYears(person).length === 0 && isRecent(person, now))) {
      alone.push(person);
    }
  }
  return { families, parents, alone };
}

/** The families, their parents, and the people without one. */
export async function importPeople(context: Context): Promise<void> {
  const { source, site, journal, report, now } = context;
  const { families, parents, alone } = selectPeople(source, now);
  const peopleOf = groupBy(source.people, 'Famille');

  for (let left = source.families.length - families.length; left > 0; left -= 1) report.leave('families', PAST_RETENTION);
  await importRows({
    kind: 'families',
    rows: families,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const first = peopleOf.get(row.id)?.[0];
      const name = text(row, 'Nom du foyer', MAX_NAME) ?? (first ? text(first, 'Nom', MAX_NAME) : null);
      if (!name) report.list('families', row.id, 'no name: written as a dash');
      const { id } = await site.post<{ id: string }>('/api/families', { name: name ?? NO_NAME, notes: text(row, 'Notes') });
      return { outcome: 'created', siteId: id };
    },
  });

  const kind = 'people';
  const personOf = (row: Row) => {
    const firstName = text(row, 'Prénom', MAX_NAME);
    const lastName = text(row, 'Nom', MAX_NAME);
    if (!firstName || !lastName) report.list(kind, row.id, 'first or last name missing: written as a dash');
    const address = email(row, 'Email');
    if (address.isUnreadable) report.list(kind, row.id, 'e-mail address left out: unreadable');
    const number = phone(row, 'Téléphone');
    if (number.isUnreadable) report.list(kind, row.id, 'phone left out: unreadable');
    return {
      firstName: firstName ?? NO_NAME,
      lastName: lastName ?? NO_NAME,
      email: address.value,
      phone: number.value,
      occupation: text(row, 'Métier', MAX_LINE),
      careersForum: choice(row, 'Forum des métiers', FORUM) ?? null,
    };
  };
  const withoutFamily = async (row: Row) => {
    const { id } = await site.post<{ id: string }>('/api/guardians', personOf(row));
    return { outcome: 'created', siteId: id } as const;
  };

  for (let left = source.people.length - parents.length - alone.length; left > 0; left -= 1) report.leave(kind, PAST_RETENTION);
  await importRows({
    kind,
    rows: parents,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const familyId = journal.get('families', link(row, 'Famille')!);
      if (!familyId) {
        report.list(kind, row.id, 'its family was refused: imported without one');
        return withoutFamily(row);
      }
      const { guardians } = await site.post<{ guardians: { id: string; rank: string }[] }>(
        `/api/families/${familyId}/guardians`,
        personOf(row),
      );
      // The one just added: the second when there are two.
      const added = guardians.find(({ rank }) => rank === 'SECOND') ?? guardians[0]!;
      return { outcome: 'created', siteId: added.id };
    },
  });
  const keptFamilies = new Set(families.map(({ id }) => id));
  await importRows({
    kind,
    rows: alone,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: (row) => {
      if (keptFamilies.has(link(row, 'Famille') ?? '')) {
        report.list(kind, row.id, 'third parent of its family: imported without one');
      }
      return withoutFamily(row);
    },
  });

  await importRows({
    kind: 'invitations',
    rows: source.people.filter((row) => journal.get(kind, row.id) && instant(row, 'Invitation WhatsApp')),
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const id = journal.get(kind, row.id)!;
      await site.post('/api/channels/invitations', { guardianIds: [id], invitedAt: instant(row, 'Invitation WhatsApp') });
      return { outcome: 'updated', siteId: id };
    },
  });
}

/** One child per school of the family's last membership, without a level: NocoDB knows no more. */
export async function importChildren({ source, site, journal, report }: Context): Promise<void> {
  const yearOf = yearLookup(source);
  const schools = byId(source, 'schools');
  const rankOf = (row: Row) => `${yearOf(row) ?? 0} ${instant(row, 'Date') ?? ''}`;
  const rows = [...groupBy(source.memberships, 'Famille')].flatMap(([familyId, memberships]) => {
    if (!journal.get('families', familyId)) return [];
    const last = memberships
      .filter((row) => links(row, 'Établissements').length > 0)
      .toSorted((a, b) => rankOf(a).localeCompare(rankOf(b)))
      .at(-1);
    return last ? [...new Set(links(last, 'Établissements'))].map((schoolId) => ({ familyId, schoolId })) : [];
  });
  await importRows({
    kind: 'children',
    rows,
    sourceId: ({ familyId, schoolId }) => `${familyId}/${schoolId}`,
    journal,
    report,
    write: async ({ familyId, schoolId }) => {
      const onSite = journal.get('schools', schoolId);
      const row = schools.get(schoolId);
      const school = onSite
        ? { schoolId: onSite }
        : { otherSchool: (row && text(row, 'Nom', MAX_LINE)) ?? 'Établissement inconnu' };
      const { children } = await site.post<{ children: { id: string; rank: number }[] }>(
        `/api/families/${journal.get('families', familyId)}/children`,
        school,
      );
      return { outcome: 'created', siteId: children.toSorted((a, b) => a.rank - b.rank).at(-1)!.id };
    },
  });
}

/** When a cheque or cash was received: the day noted, or the membership's when it is only ticked. */
function receivedAt(row: Row): string | null {
  const date = day(row, 'Date réception chèque');
  // Noon, so that the day is the same in Paris as in UTC.
  if (date) return `${date}T12:00:00.000Z`;
  return checked(row, 'Chèque reçu') ? instant(row, 'Date') : null;
}

/** Every membership of the families kept, as it was: status, origin, HelloAsso reference. */
export async function importMemberships({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'memberships';
  const yearOf = yearLookup(source);
  const families = new Set(source.families.map(({ id }) => id));
  const problemOf = (row: Row) => {
    const family = link(row, 'Famille');
    if (!family || !families.has(family)) return 'no family';
    if (yearOf(row) === null) return 'no school year';
    return null;
  };
  const rows = source.memberships.filter((row) => {
    const problem = problemOf(row);
    if (problem) {
      report.leave(kind, problem);
      report.list(kind, row.id, `${problem}: left out`);
      return false;
    }
    if (journal.get('families', link(row, 'Famille')!)) return true;
    report.leave(kind, 'its family is not imported');
    return false;
  });

  // What HelloAsso already brought to the site keeps its place there.
  const references = new Map<string, string>();
  const years = new Set(rows.filter(({ id }) => journal.get(kind, id) === undefined).map((row) => yearOf(row)!));
  for (const year of years) {
    const onSite = await site.listAll<{ id: string; helloAssoRef?: string | null }>('/api/memberships', { year: String(year) });
    for (const { id, helloAssoRef } of onSite) if (helloAssoRef) references.set(helloAssoRef, id);
  }

  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const helloAssoRef = text(row, 'Réf. HelloAsso', MAX_LINE);
      const known = helloAssoRef ? references.get(helloAssoRef) : undefined;
      if (known) {
        report.list(kind, row.id, 'already on the site, by its HelloAsso reference');
        return { outcome: 'skipped', siteId: known };
      }
      const online = cents(row, 'Payé en ligne');
      const origin = choice(row, 'Source', ORIGIN) ?? (helloAssoRef ? 'HELLOASSO' : 'MANUAL');
      const typedMeans = choice(row, 'Mode de règlement', MEANS);
      const means = typedMeans ?? (online || origin === 'HELLOASSO' ? 'CARD' : 'CHEQUE');
      if (!typedMeans) report.list(kind, row.id, `no payment means: taken as ${means}`);
      const status = choice(row, 'Statut', STATUS);
      if (!status) report.list(kind, row.id, 'no status: taken as PENDING');
      const typedDate = instant(row, 'Date');
      if (!typedDate) report.list(kind, row.id, 'no date: taken from its record');
      const joinedAt = typedDate ?? instant(row, 'CreatedAt');
      const payer = email(row, 'Email payeur');
      if (payer.isUnreadable) report.list(kind, row.id, 'payer’s address left out: unreadable');
      const received = receivedAt(row);

      const { id } = await site.post<{ id: string }>('/api/memberships', {
        familyId: journal.get('families', link(row, 'Famille')!),
        firstYear: yearOf(row),
        ...(joinedAt && { joinedAt }),
        paymentMeans: means,
        rate: text(row, 'Tarif HelloAsso', MAX_LINE),
        // Left out, the site takes the fee of the year.
        ...(online !== null && { feeCents: online }),
        donationCents: cents(row, 'Don') ?? 0,
        payerEmail: payer.value,
        comment: text(row, 'Commentaire'),
        origin,
        status: status ?? 'PENDING',
        ...(helloAssoRef && { helloAssoRef }),
        ...(received && { paymentReceivedAt: received }),
      });
      if (helloAssoRef) references.set(helloAssoRef, id);
      return { outcome: 'created', siteId: id };
    },
  });
}

/** Whether the site holds, by year and status, the memberships imported. Counts only. */
export async function checkMemberships({ source, site, journal, report }: Context): Promise<void> {
  const yearOf = yearLookup(source);
  const imported = source.memberships.filter(({ id }) => journal.get('memberships', id) !== undefined);
  for (const year of [...new Set(imported.map((row) => yearOf(row)!))].sort()) {
    const inNocoDb = imported.filter((row) => yearOf(row) === year).map((row) => choice(row, 'Statut', STATUS) ?? 'PENDING');
    const onSite = (await site.listAll<{ status: string }>('/api/memberships', { year: String(year) })).map(({ status }) => status);
    for (const status of Object.values(STATUS)) {
      const expected = inNocoDb.filter((each) => each === status).length;
      const found = onSite.filter((each) => each === status).length;
      if (expected + found === 0) continue;
      const verdict = expected === found ? 'same' : 'DIFFERENT';
      report.list('check of memberships', `${year} ${status}`, `${expected} in NocoDB, ${found} on the site: ${verdict}`);
    }
  }
}
