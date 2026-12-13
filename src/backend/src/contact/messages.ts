import type { FastifyBaseLogger } from 'fastify';
import { writeWithAudit, type AuditAuthor } from '../audit/audit.js';
import { whereStatus } from '../content/publication.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { ContactMessageState, ContactTopic, Prisma } from '../generated/prisma/client.js';
import { describeMailError, type Mailer } from '../mail/mailer.js';
import { listAddressesOf } from '../management/elections.js';
import { readSettings } from '../settings/settings.js';
import { contactEmail } from './contact-email.js';

/** The subjects that need neither an action nor a school, as the form names them. */
export const GENERAL_TOPICS = {
  ASSOCIATION: 'L’association',
  MEMBERSHIP: 'L’adhésion',
  OTHER: 'Autre sujet',
} as const satisfies Partial<Record<ContactTopic, string>>;

export interface NewMessage {
  name: string;
  email: string;
  topic: ContactTopic;
  /** The slug of a published action, for the topic ACTION. */
  action?: string | undefined;
  /** The slug of an active school, for the topic SCHOOL. */
  school?: string | undefined;
  message: string;
}

interface Subject {
  label: string;
  actionId: string | null;
  schoolId: string | null;
  /** The addresses of the action, if it has any. */
  own: string[];
}

const unknownSubject = () =>
  new ApiError(400, 'unknown_subject', 'Choose a published action, an active school or a general topic');

async function subjectOf(db: Database, input: NewMessage): Promise<Subject> {
  if (input.topic === 'ACTION') {
    const action = input.action
      ? await db.contentAction.findFirst({
          where: { slug: input.action, ...whereStatus('PUBLISHED') },
          select: { id: true, name: true, contactEmails: true },
        })
      : null;
    if (!action) throw unknownSubject();
    return { label: action.name, actionId: action.id, schoolId: null, own: action.contactEmails };
  }
  if (input.topic === 'SCHOOL') {
    const school = input.school
      ? await db.school.findFirst({
          where: { slug: input.school, active: true },
          select: { id: true, shortName: true },
        })
      : null;
    if (!school) throw unknownSubject();
    // The addresses of its ALPE list this year.
    return { label: school.shortName, actionId: null, schoolId: school.id, own: await listAddressesOf(db, school.id) };
  }
  if (input.action || input.school) throw unknownSubject();
  return { label: GENERAL_TOPICS[input.topic], actionId: null, schoolId: null, own: [] };
}

/**
 * Who receives a message: the addresses of its action or its school's list with the general
 * address in copy, or the general address alone. Nobody when neither is set; the message waits in the inbox.
 */
export function recipientsOf(own: string[], general: string | null): { to: string[]; cc: string[] } {
  if (own.length > 0) {
    return { to: own, cc: general && !own.includes(general) ? [general] : [] };
  }
  return { to: general ? [general] : [], cc: [] };
}

const VISITOR: AuditAuthor = { type: 'SYSTEM' };

export interface ContactServices {
  db: Database;
  mailer: Mailer;
  log: FastifyBaseLogger;
  /** The address of the public site, for the link to the inbox. */
  siteUrl: string;
}

/** Stores the message first, so that a delivery failure loses nothing, then mails it. */
export async function receiveMessage(
  { db, mailer, log, siteUrl }: ContactServices,
  input: NewMessage,
): Promise<void> {
  const subject = await subjectOf(db, input);
  const { contactEmail: general } = await readSettings(db);
  const { to, cc } = recipientsOf(subject.own, general);

  const { id } = await writeWithAudit(db, VISITOR, async (tx, audit) => {
    const created = await tx.contactMessage.create({
      data: {
        name: input.name,
        email: input.email,
        topic: input.topic,
        actionId: subject.actionId,
        schoolId: subject.schoolId,
        subject: subject.label,
        message: input.message,
      },
      select: { id: true },
    });
    await audit.record({
      action: 'CREATE',
      objectType: 'CONTACT_MESSAGE',
      objectId: created.id,
      summary: `Message de contact reçu : ${subject.label}`,
    });
    return created;
  });

  if (to.length === 0) return;
  try {
    await mailer.send(
      contactEmail({
        to,
        cc,
        name: input.name,
        email: input.email,
        subject: subject.label,
        message: input.message,
        link: `${siteUrl}/admin/messages/${id}`,
      }),
    );
  } catch (error) {
    // The message waits in the inbox, which says that nobody was mailed.
    log.warn({ mailError: describeMailError(error), messageId: id }, 'Contact message not mailed');
    return;
  }
  await writeWithAudit(db, VISITOR, async (tx, audit) => {
    // Bookkeeping of the delivery: the reception is already in the log.
    await tx.contactMessage.update({ where: { id }, data: { mailedTo: [...to, ...cc] } });
    audit.nothingToRecord();
  });
}

const SUMMARY = {
  id: true,
  name: true,
  email: true,
  topic: true,
  subject: true,
  receivedAt: true,
  state: true,
} as const satisfies Prisma.ContactMessageSelect;

export interface InboxFilter {
  state: ContactMessageState;
  topic?: ContactTopic | undefined;
  /** A head of list reads the messages about its schools only; null for every message. */
  schools?: string[] | null;
}

const within = (schools: string[] | null | undefined) => (schools ? { schoolId: { in: schools } } : {});

/** The newest first; the count to handle goes with every page, for the header. */
export async function inbox(db: Database, { state, topic, schools }: InboxFilter, skip: number, take: number) {
  const where = { state, ...(topic && { topic }), ...within(schools) };
  const [items, total, toHandle] = await Promise.all([
    db.contactMessage.findMany({ where, select: SUMMARY, orderBy: { receivedAt: 'desc' }, skip, take }),
    db.contactMessage.count({ where }),
    db.contactMessage.count({ where: { state: 'TO_HANDLE', ...within(schools) } }),
  ]);
  return { items, total, toHandle };
}

const DETAIL = {
  ...SUMMARY,
  message: true,
  mailedTo: true,
  handledAt: true,
  handledBy: { select: { id: true, name: true } },
  action: { select: { id: true, name: true } },
  school: { select: { id: true, shortName: true } },
} as const satisfies Prisma.ContactMessageSelect;

export async function readMessage(db: Database, id: string, schools: string[] | null = null) {
  // A message outside one's schools is as if it did not exist.
  const message = await db.contactMessage.findFirst({ where: { id, ...within(schools) }, select: DETAIL });
  if (!message) throw new ApiError(404, 'not_found', 'Message not found');
  return message;
}

/** Once handled, a message stays so: the answer has gone. */
export function handleMessage(db: Database, author: AuditAuthor, accountId: string, id: string, schools: string[] | null = null) {
  return writeWithAudit(db, author, async (tx, audit) => {
    // The state is checked by the write itself: of two people at once, only the first counts.
    const { count } = await tx.contactMessage.updateMany({
      where: { id, state: 'TO_HANDLE', ...within(schools) },
      data: { state: 'HANDLED', handledAt: new Date(), handledById: accountId },
    });
    if (count === 0) {
      if ((await tx.contactMessage.count({ where: { id, ...within(schools) } })) === 0) {
        throw new ApiError(404, 'not_found', 'Message not found');
      }
      audit.nothingToRecord();
    } else {
      await audit.record({
        action: 'UPDATE',
        objectType: 'CONTACT_MESSAGE',
        objectId: id,
        summary: 'Message de contact traité',
      });
    }
    return tx.contactMessage.findUniqueOrThrow({ where: { id }, select: DETAIL });
  });
}

/** For spam, or someone who asks to be forgotten before the retention period ends. */
export function deleteMessage(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeWithAudit(db, author, async (tx, audit) => {
    const { count } = await tx.contactMessage.deleteMany({ where: { id } });
    if (count === 0) throw new ApiError(404, 'not_found', 'Message not found');
    await audit.record({
      action: 'DELETE',
      objectType: 'CONTACT_MESSAGE',
      objectId: id,
      summary: 'Message de contact supprimé',
    });
  });
}
