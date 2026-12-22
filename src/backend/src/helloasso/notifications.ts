import type { FastifyBaseLogger } from 'fastify';
import { writeWithAudit, type AuditAuthor, type AuditRecorder, type Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import type { Membership, NotificationResult, Prisma, SchoolYear } from '../generated/prisma/client.js';
import { describeMailError, type Mailer } from '../mail/mailer.js';
import { PERSON_FIELDS, RANKS, writeFamilies } from '../management/families.js';
import { notifyDouble } from '../management/memberships.js';
import { fold, phoneKey } from '../management/normalize.js';
import { helloAssoErrorEmail } from './error-email.js';
import { matchFamily, matchGuardian } from './matching.js';
import {
  canMove,
  eventTypeOf,
  formSlugOf,
  itemRefsOf,
  readOrder,
  statusOfItem,
  statusOfPayment,
  type Order,
  type OrderMembership,
  type OrderParent,
} from './orders.js';

const SYSTEM: AuditAuthor = { type: 'SYSTEM' };
const MAX_TEXT_LENGTH = 120;

export interface HelloAssoServices {
  db: Database;
  mailer: Mailer;
  log: FastifyBaseLogger;
  /** The address of the site, for the links of the e-mails. */
  siteUrl: string;
}

/** A refusal of ours, worded for the back-office: it never quotes the notification. */
class ProcessingError extends Error {}

interface Outcome {
  result: NotificationResult;
  message: string | null;
  membershipIds: string[];
  /** The family and year of each membership touched, to look for doubles once committed. */
  touched: { familyId: string; schoolYearId: string }[];
}

const outcome = (result: NotificationResult, message: string | null, memberships: Membership[] = []): Outcome => ({
  result,
  message,
  membershipIds: memberships.map(({ id }) => id),
  touched: memberships.map(({ familyId, schoolYearId }) => ({ familyId, schoolYearId })),
});

/** Archives a notification as received, before anything else: a failure later loses nothing. */
export async function archiveNotification(db: Database, body: unknown): Promise<string> {
  return writeWithAudit(db, SYSTEM, async (tx, audit) => {
    const { id } = await tx.helloAssoNotification.create({
      data: { eventType: eventTypeOf(body), body: body as Prisma.InputJsonValue, itemRefs: itemRefsOf(body) },
      select: { id: true },
    });
    // The archive is its own trace: the log would only repeat it.
    audit.nothingToRecord();
    return id;
  });
}

/**
 * Processes an archived notification, or processes it again: the result is the same whatever the
 * number of times. One at a time with every write on people, under their lock, so that an order
 * and its payment arriving together make one family.
 */
export async function processNotification(services: HelloAssoServices, id: string): Promise<NotificationResult> {
  const { db, log } = services;
  let done: Outcome;
  try {
    done = await writeFamilies(db, SYSTEM, async (tx, audit) => {
      const notification = await tx.helloAssoNotification.findUniqueOrThrow({ where: { id } });
      const result = await handle(tx, audit, notification.eventType, notification.body);
      await tx.helloAssoNotification.update({
        where: { id },
        data: {
          result: result.result,
          message: result.message,
          processedAt: new Date(),
          memberships: { set: result.membershipIds.map((membershipId) => ({ id: membershipId })) },
        },
      });
      // The result is recorded on the notification; each change made has its own line.
      audit.nothingToRecord();
      return result;
    });
  } catch (error) {
    const message = error instanceof ProcessingError ? error.message : 'Erreur inattendue pendant le traitement.';
    // Only what cannot name anybody: the notification's identifier and the kind of error.
    log.error({ notificationId: id, errorName: error instanceof Error ? error.name : 'unknown' }, 'HelloAsso notification not processed');
    await writeWithAudit(db, SYSTEM, async (tx, audit) => {
      await tx.helloAssoNotification.update({ where: { id }, data: { result: 'ERROR', message, processedAt: new Date() } });
      audit.nothingToRecord();
    });
    await mailError(services, id);
    return 'ERROR';
  }
  for (const { familyId, schoolYearId } of done.touched) {
    await notifyDouble(services, familyId, schoolYearId);
  }
  return done.result;
}

/**
 * An order read from the HelloAsso API, applied by the same rules as its notification: what it
 * changes is the same, and applying it again changes nothing.
 */
export async function applyOrder(services: HelloAssoServices, year: SchoolYear, order: unknown): Promise<string[]> {
  const done = await writeFamilies(services.db, SYSTEM, async (tx, audit) => {
    const result = await handleOrder(tx, audit, year, { eventType: 'Order', data: order });
    // Each change made has its own line; an order already known makes none.
    audit.nothingToRecord();
    return result;
  });
  for (const { familyId, schoolYearId } of done.touched) {
    await notifyDouble(services, familyId, schoolYearId);
  }
  return done.membershipIds;
}

async function mailError({ db, mailer, log, siteUrl }: HelloAssoServices, id: string): Promise<void> {
  const admins = await db.user.findMany({ where: { role: 'ADMIN', disabledAt: null }, select: { email: true } });
  if (admins.length === 0) return;
  try {
    await mailer.send(helloAssoErrorEmail({ to: admins.map(({ email }) => email), link: `${siteUrl}/admin/helloasso/${id}` }));
  } catch (error) {
    log.warn({ mailError: describeMailError(error), notificationId: id }, 'HelloAsso error not mailed');
  }
}

async function handle(tx: Transaction, audit: AuditRecorder, eventType: string | null, body: unknown): Promise<Outcome> {
  if (eventType === 'Form') return outcome('IGNORED', 'Notification de formulaire : rien à enregistrer.');
  if (eventType !== 'Order' && eventType !== 'Payment') return outcome('IGNORED', 'Type de notification que le site ne traite pas.');

  const formSlug = formSlugOf(body);
  const year = formSlug ? await tx.schoolYear.findUnique({ where: { helloAssoFormSlug: formSlug } }) : null;
  if (!year) return outcome('IGNORED', 'Autre formulaire HelloAsso que celui des adhésions d’une année.');

  return eventType === 'Order' ? handleOrder(tx, audit, year, body) : handlePayment(tx, audit, body);
}

// ---------------------------------------------------------------------------------------------
// Payments.
// ---------------------------------------------------------------------------------------------

const paymentState = (body: unknown): string => {
  const data = (body as { data?: { state?: unknown } } | null)?.data;
  return typeof data?.state === 'string' ? data.state : '';
};

/** Rule B: a payment authorised validates a card payment waiting; a refund applies from anywhere. */
async function applyPayment(tx: Transaction, audit: AuditRecorder, membership: Membership, state: string): Promise<Membership> {
  const target = statusOfPayment(state);
  if (!target || !canMove(membership.status, target)) return membership;
  // A cheque or cash is validated by the treasury receiving it, never by HelloAsso.
  if (target === 'VALIDATED' && membership.paymentMeans !== 'CARD') return membership;
  const updated = await tx.membership.update({ where: { id: membership.id }, data: { status: target } });
  await audit.record({
    action: 'UPDATE',
    objectType: 'MEMBERSHIP',
    objectId: membership.id,
    summary: 'Adhésion mise à jour par un paiement HelloAsso',
    changes: [{ field: 'statut' }],
  });
  return updated;
}

async function handlePayment(tx: Transaction, audit: AuditRecorder, body: unknown): Promise<Outcome> {
  const state = paymentState(body);
  if (!statusOfPayment(state)) return outcome('IGNORED', 'État de paiement sans effet sur les adhésions.');
  const memberships = await tx.membership.findMany({ where: { helloAssoRef: { in: itemRefsOf(body) } } });
  if (memberships.length === 0) {
    return outcome('PROCESSED', 'Commande pas encore reçue : ce paiement s’appliquera à son arrivée.');
  }
  const updated: Membership[] = [];
  for (const membership of memberships) updated.push(await applyPayment(tx, audit, membership, state));
  return outcome('PROCESSED', null, updated);
}

/** The payments that arrived before their order, applied in the order they came. */
async function applyWaitingPayments(tx: Transaction, audit: AuditRecorder, membership: Membership): Promise<Membership> {
  if (!membership.helloAssoRef) return membership;
  const payments = await tx.helloAssoNotification.findMany({
    where: { eventType: 'Payment', itemRefs: { has: membership.helloAssoRef } },
    orderBy: { receivedAt: 'asc' },
    select: { id: true, body: true },
  });
  let current = membership;
  for (const payment of payments) {
    current = await applyPayment(tx, audit, current, paymentState(payment.body));
    await tx.helloAssoNotification.update({
      where: { id: payment.id },
      data: { message: null, memberships: { connect: { id: membership.id } } },
    });
  }
  return current;
}

// ---------------------------------------------------------------------------------------------
// Orders.
// ---------------------------------------------------------------------------------------------

type FamilyGuardian = Prisma.GuardianGetPayload<{ include: { account: { select: { id: true } } } }>;

/** Rule 8: the family of the membership, or of an address, or of a phone; none to create. */
async function findFamily(tx: Transaction, parents: OrderParent[]): Promise<string | null> {
  const emails = parents.map(({ email }) => email).filter(Boolean);
  const phones = parents.map(({ phone }) => phone).filter((phone): phone is string => phone !== null);
  if (emails.length === 0 && phones.length === 0) return null;
  const known = await tx.guardian.findMany({
    where: {
      familyId: { not: null },
      OR: [
        ...(emails.length > 0 ? [{ email: { in: emails, mode: 'insensitive' as const } }] : []),
        ...(phones.length > 0 ? [{ phone: { in: phones } }] : []),
      ],
    },
    select: { id: true, familyId: true, firstName: true, email: true, emailUnverified: true, phone: true },
  });
  if (known.length === 0) return null;
  const families = [...new Set(known.map(({ familyId }) => familyId as string))];
  const latest = await tx.membership.groupBy({
    by: ['familyId'],
    where: { familyId: { in: families } },
    _max: { joinedAt: true },
  });
  const lastJoined = new Map(latest.map(({ familyId, _max }) => [familyId, _max.joinedAt?.getTime() ?? 0]));
  return matchFamily(
    parents,
    known.map((guardian) => ({ ...guardian, familyId: guardian.familyId as string })),
    lastJoined,
  );
}

type PersonField = 'firstName' | 'lastName' | 'phone' | 'occupation';
const IDENTITY: ReadonlySet<PersonField> = new Set(['firstName', 'lastName']);

/** Whether two values say the same: a phone by its key, a text whatever its case and accents. */
const sameValue = (field: PersonField, a: string, b: string) =>
  field === 'phone' ? phoneKey(a) === phoneKey(b) : fold(a) === fold(b);

/**
 * The decision of 1 December 2026: an empty field is filled; a difference applies at once when the
 * payer's address is one of the family's, and becomes a proposed change otherwise. The address of a
 * parent is never replaced, and the identity of a person linked to an account never changes by a
 * notification. The log names the fields, never their values.
 */
async function updateParent(
  tx: Transaction,
  audit: AuditRecorder,
  guardian: FamilyGuardian,
  parent: OrderParent,
  isTrusted: boolean,
  membershipId: string,
) {
  const proposed: Record<PersonField, string> = {
    firstName: parent.firstName,
    lastName: parent.lastName,
    phone: parent.phone ?? '',
    occupation: parent.occupation.slice(0, MAX_TEXT_LENGTH),
  };
  const direct: Partial<Record<PersonField | 'email', string>> = {};
  const proposals: PersonField[] = [];
  for (const field of Object.keys(proposed) as PersonField[]) {
    const value = proposed[field];
    const current = guardian[field] ?? '';
    if (!value || sameValue(field, current, value)) continue;
    if (!current || (isTrusted && !(IDENTITY.has(field) && guardian.account))) direct[field] = value;
    else proposals.push(field);
  }
  if (!guardian.email && parent.email) direct.email = parent.email;

  if (Object.keys(direct).length > 0) {
    // An address given to HelloAsso is no longer one another family typed for this parent.
    await tx.guardian.update({ where: { id: guardian.id }, data: { ...direct, ...(direct.email && { emailUnverified: false }) } });
    const changed = Object.keys(direct) as (keyof typeof PERSON_FIELDS)[];
    await audit.record({
      action: 'UPDATE',
      objectType: 'GUARDIAN',
      objectId: guardian.id,
      summary: `Fiche complétée par une adhésion HelloAsso : ${changed.map((field) => PERSON_FIELDS[field]).join(', ')}`,
      changes: changed.map((field) => ({ field: PERSON_FIELDS[field] })),
    });
  }
  for (const field of proposals) {
    const waiting = await tx.proposedChange.count({
      where: { guardianId: guardian.id, field, proposedValue: proposed[field], state: 'PENDING' },
    });
    if (waiting > 0) continue;
    const change = await tx.proposedChange.create({
      data: { guardianId: guardian.id, field, currentValue: guardian[field], proposedValue: proposed[field], membershipId },
    });
    await audit.record({
      action: 'CREATE',
      objectType: 'PROPOSED_CHANGE',
      objectId: change.id,
      summary: `Modification proposée par une adhésion HelloAsso : ${PERSON_FIELDS[field]}`,
      changes: [{ field: PERSON_FIELDS[field] }],
    });
  }
}

/** Each parent of the order on the family's record: found and updated, or added while there is room. */
async function placeParents(
  tx: Transaction,
  audit: AuditRecorder,
  familyId: string,
  item: OrderMembership,
  isTrusted: boolean,
  membershipId: string,
): Promise<string[]> {
  const notes: string[] = [];
  const used = new Set<string>();
  for (const parent of item.parents) {
    const guardians = await tx.guardian.findMany({
      where: { familyId },
      orderBy: { rank: 'asc' },
      include: { account: { select: { id: true } } },
    });
    const match = matchGuardian(parent, guardians.filter(({ id }) => !used.has(id)));
    if (match) {
      used.add(match.id);
      await updateParent(tx, audit, match, parent, isTrusted, membershipId);
      continue;
    }
    const rank = RANKS.find((each) => !guardians.some((guardian) => guardian.rank === each));
    if (!rank || !parent.firstName || !parent.lastName) {
      notes.push(rank ? 'Un parent sans prénom ou sans nom n’a pas été ajouté.' : 'Un parent n’a pas été ajouté : la famille a déjà deux parents.');
      continue;
    }
    const created = await tx.guardian.create({
      data: {
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email || null,
        phone: parent.phone,
        occupation: parent.occupation.slice(0, MAX_TEXT_LENGTH) || null,
        familyId,
        rank,
      },
    });
    used.add(created.id);
    await audit.record({
      action: 'CREATE',
      objectType: 'GUARDIAN',
      objectId: created.id,
      summary: `${rank === 'FIRST' ? 'Parent 1' : 'Parent 2'} créé par une adhésion HelloAsso`,
    });
  }
  return notes;
}

/**
 * Rule 12: a child per school answered, unless the family already has one there. A school not in
 * the list is kept as typed, to be chosen in the back-office.
 */
async function placeChildren(tx: Transaction, audit: AuditRecorder, familyId: string, answers: string[]) {
  if (answers.length === 0) return;
  const schools = await tx.school.findMany({ select: { id: true, shortName: true, fullName: true, helloAssoLabel: true } });
  const children = await tx.child.findMany({ where: { familyId }, select: { schoolId: true, otherSchool: true, rank: true } });
  let rank = children.reduce((highest, child) => Math.max(highest, child.rank), 0);
  for (const answer of answers) {
    const key = fold(answer);
    const school = schools.find(({ helloAssoLabel, shortName, fullName }) =>
      [helloAssoLabel, shortName, fullName].some((name) => name && fold(name) === key),
    );
    const isKnown = children.some((child) => (school ? child.schoolId === school.id : fold(child.otherSchool) === key));
    if (isKnown) continue;
    rank += 1;
    const child = await tx.child.create({
      data: { familyId, rank, schoolId: school?.id ?? null, otherSchool: school ? null : answer.slice(0, MAX_TEXT_LENGTH) },
    });
    children.push(child);
    await audit.record({
      action: 'CREATE',
      objectType: 'FAMILY',
      objectId: familyId,
      summary: `Enfant ajouté par une adhésion HelloAsso${school ? '' : ' : établissement à choisir'}`,
    });
  }
}

async function handleOrder(tx: Transaction, audit: AuditRecorder, year: SchoolYear, body: unknown): Promise<Outcome> {
  let order: Order;
  try {
    order = readOrder(body);
  } catch {
    throw new ProcessingError('Commande illisible : la notification ne suit pas le format attendu.');
  }
  if (order.memberships.length === 0) return outcome('IGNORED', 'Commande sans adhésion.');

  const memberships: Membership[] = [];
  const notes: string[] = [];
  for (const [index, item] of order.memberships.entries()) {
    const existing = await tx.membership.findUnique({ where: { helloAssoRef: item.ref } });
    let familyId = existing?.familyId ?? (await findFamily(tx, item.parents));
    let isTrusted = false;
    if (familyId) {
      isTrusted = order.payerEmail !== '' && (await tx.guardian.count({
        where: { familyId, email: { equals: order.payerEmail, mode: 'insensitive' } },
      })) > 0;
    } else {
      const [first] = item.parents;
      const family = await tx.family.create({ data: { name: first?.lastName || first?.firstName || 'Sans nom' } });
      await audit.record({ action: 'CREATE', objectType: 'FAMILY', objectId: family.id, summary: 'Famille créée par une adhésion HelloAsso' });
      familyId = family.id;
      // Nothing to protect yet: what the order says fills the record.
      isTrusted = true;
    }

    let membership: Membership;
    if (existing) {
      membership = existing;
      const next = statusOfItem(item.state, existing.paymentMeans);
      if (canMove(existing.status, next)) {
        membership = await tx.membership.update({ where: { id: existing.id }, data: { status: next } });
        await audit.record({
          action: 'UPDATE',
          objectType: 'MEMBERSHIP',
          objectId: existing.id,
          summary: 'Adhésion mise à jour par une commande HelloAsso',
          changes: [{ field: 'statut' }],
        });
      }
    } else {
      membership = await tx.membership.create({
        data: {
          familyId,
          schoolYearId: year.id,
          joinedAt: order.date,
          helloAssoRef: item.ref,
          status: statusOfItem(item.state, item.paymentMeans),
          paymentMeans: item.paymentMeans,
          rate: item.rate.slice(0, MAX_TEXT_LENGTH) || null,
          feeCents: item.amountCents,
          donationCents: index === 0 ? order.donationCents : 0,
          payerEmail: order.payerEmail || null,
          origin: 'HELLOASSO',
        },
      });
      await audit.record({ action: 'CREATE', objectType: 'MEMBERSHIP', objectId: membership.id, summary: 'Adhésion reçue de HelloAsso' });
      membership = await applyWaitingPayments(tx, audit, membership);
    }

    notes.push(...(await placeParents(tx, audit, familyId, item, isTrusted, membership.id)));
    await placeChildren(tx, audit, familyId, item.schools);
    memberships.push(membership);
  }
  return outcome('PROCESSED', notes.length > 0 ? [...new Set(notes)].join(' ') : null, memberships);
}
