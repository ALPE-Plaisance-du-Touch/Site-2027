import { writeWithAudit, type AuditAuthor, type Transaction } from '../audit/audit.js';
import { membership } from '../content/public.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { Prisma } from '../generated/prisma/client.js';
import type {
  ChannelKind,
  ChannelPopulation,
  ChannelRequestState,
  GapReason,
  GapState,
  RequestDecidedBy,
  RequestDecision,
  RequestHandling,
} from '../generated/prisma/client.js';
import { standingOf } from '../management/memberships.js';
import { storedPhone } from '../management/normalize.js';
import { readSettings } from '../settings/settings.js';

/**
 * The data of the messaging channels, for the external workflows: stored and served, with no rule
 * of workflows 5 to 8 (`regles-metier-workflows.md`, e). Each write is one transaction and one line
 * of the log, whatever the number of rows.
 */

function writeChannels<Result>(db: Database, author: AuditAuthor, summary: (result: Result) => string, write: (tx: Transaction) => Promise<Result>) {
  return writeWithAudit(db, author, async (tx, audit) => {
    const result = await write(tx);
    await audit.record({ action: 'UPDATE', objectType: 'CHANNEL', objectId: 'lot', summary: summary(result) });
    return result;
  });
}

async function channelIdsOf(tx: Transaction, jids: string[]): Promise<Map<string, string>> {
  const channels = await tx.channel.findMany({ where: { whatsappJid: { in: [...new Set(jids)] } }, select: { id: true, whatsappJid: true } });
  const ids = new Map(channels.map(({ id, whatsappJid }) => [whatsappJid, id]));
  const missing = jids.find((jid) => !ids.has(jid));
  if (missing !== undefined) throw new ApiError(400, 'unknown_channel', 'A channel of this batch is unknown: synchronise it first');
  return ids;
}

async function refuseUnknownGuardians(tx: Transaction, ids: (string | null | undefined)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (wanted.length > 0 && (await tx.guardian.count({ where: { id: { in: wanted } } })) !== wanted.length) {
    throw new ApiError(400, 'unknown_guardian', 'A person of this batch does not exist');
  }
}

// ---------------------------------------------------------------------------------------------
// Communities and channels.
// ---------------------------------------------------------------------------------------------

export interface CommunityInput {
  jid: string;
  name: string;
  isActive?: boolean;
  notes?: string | null;
  schoolId?: string | null;
}

export function upsertCommunities(db: Database, author: AuditAuthor, items: CommunityInput[]) {
  return writeChannels(db, author, (count) => `Communautés enregistrées : ${count}`, async (tx) => {
    for (const { jid, ...fields } of items) {
      await tx.community.upsert({ where: { whatsappJid: jid }, create: { whatsappJid: jid, ...fields }, update: fields });
    }
    return items.length;
  });
}

export interface ChannelSync {
  jid: string;
  name: string;
  communityJid?: string | null;
  kind?: ChannelKind | null;
  approvalRequired?: boolean;
  participants?: number | null;
  memberParticipants?: number | null;
  pendingRequests?: number | null;
}

/** What the workflow reads from the messaging service: names and counters, by the channel's key. */
export function syncChannels(db: Database, author: AuditAuthor, items: ChannelSync[], now = new Date()) {
  return writeChannels(db, author, (count) => `Canaux synchronisés : ${count}`, async (tx) => {
    const communityJids = [...new Set(items.map(({ communityJid }) => communityJid).filter((jid): jid is string => Boolean(jid)))];
    const communities = new Map(
      (await tx.community.findMany({ where: { whatsappJid: { in: communityJids } }, select: { id: true, whatsappJid: true } })).map(
        ({ id, whatsappJid }) => [whatsappJid, id],
      ),
    );
    if (communityJids.some((jid) => !communities.has(jid))) throw new ApiError(400, 'unknown_community', 'A community of this batch is unknown');
    for (const { jid, communityJid, ...fields } of items) {
      const data = { ...fields, ...(communityJid !== undefined && { communityId: communityJid ? (communities.get(communityJid) ?? null) : null }), lastSyncAt: now };
      await tx.channel.upsert({ where: { whatsappJid: jid }, create: { whatsappJid: jid, ...data }, update: data });
    }
    return items.length;
  });
}

export interface ChannelSettings {
  population?: ChannelPopulation;
  requestHandling?: RequestHandling;
  isMonitored?: boolean;
  notes?: string | null;
}

/** What an administrator decides for a channel: there is no screen, a token sets it. */
export function setChannel(db: Database, author: AuditAuthor, id: string, input: ChannelSettings) {
  return writeChannels(db, author, () => `Réglages d’un canal modifiés : ${Object.keys(input).join(', ')}`, async (tx) => {
    if ((await tx.channel.count({ where: { id } })) === 0) throw new ApiError(404, 'not_found', 'Channel not found');
    return tx.channel.update({ where: { id }, data: input });
  });
}

export const CHANNEL = {
  id: true,
  name: true,
  whatsappJid: true,
  kind: true,
  population: true,
  requestHandling: true,
  isMonitored: true,
  approvalRequired: true,
  participants: true,
  memberParticipants: true,
  pendingRequests: true,
  lastSyncAt: true,
  notes: true,
  community: { select: { id: true, name: true, whatsappJid: true, isActive: true } },
} as const satisfies Prisma.ChannelSelect;

/** The channels followed: those of an active community, or of none. */
export function followedChannels(db: Database) {
  return db.channel.findMany({
    where: { OR: [{ communityId: null }, { community: { isActive: true } }] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: CHANNEL,
  });
}

// ---------------------------------------------------------------------------------------------
// Gaps.
// ---------------------------------------------------------------------------------------------

export interface GapInput {
  key: string;
  channelJid: string;
  participantJid: string;
  phone?: string | null;
  whatsappName?: string | null;
  reason: GapReason;
  state?: GapState;
  isChannelAdmin?: boolean;
  isStillPresent?: boolean;
  seenAt: string;
  notes?: string | null;
  guardianId?: string | null;
  notifyRequested?: boolean;
}

/** A gap created, or updated by its key: twice the same batch gives the same rows. */
export function upsertGaps(db: Database, author: AuditAuthor, items: GapInput[]) {
  return writeChannels(db, author, (count) => `Écarts enregistrés : ${count}`, async (tx) => {
    const channels = await channelIdsOf(tx, items.map(({ channelJid }) => channelJid));
    await refuseUnknownGuardians(tx, items.map(({ guardianId }) => guardianId));
    for (const { key, channelJid, seenAt, phone, ...fields } of items) {
      const seen = new Date(seenAt);
      const data = { ...fields, channelId: channels.get(channelJid) ?? '', ...(phone !== undefined && { phone: phone && (storedPhone(phone) ?? phone) }), lastSeenAt: seen };
      await tx.channelGap.upsert({ where: { key }, create: { key, ...data, firstSeenAt: seen }, update: data });
    }
    return items.length;
  });
}

export interface GapFilter {
  channelId?: string | undefined;
  states?: GapState[] | undefined;
  notifyRequested?: boolean | undefined;
}

export const GAP = {
  id: true,
  key: true,
  participantJid: true,
  phone: true,
  whatsappName: true,
  reason: true,
  state: true,
  isChannelAdmin: true,
  isStillPresent: true,
  firstSeenAt: true,
  lastSeenAt: true,
  notes: true,
  notifications: true,
  lastNotifiedAt: true,
  notifyRequested: true,
  lastNotificationResult: true,
  channel: { select: { id: true, whatsappJid: true, name: true } },
  guardian: { select: { id: true, firstName: true, lastName: true } },
} as const satisfies Prisma.ChannelGapSelect;

export function listGaps(db: Database, { channelId, states, notifyRequested }: GapFilter) {
  return db.channelGap.findMany({
    where: {
      ...(channelId && { channelId }),
      ...(states && states.length > 0 && { state: { in: states } }),
      ...(notifyRequested !== undefined && { notifyRequested }),
    },
    orderBy: [{ lastSeenAt: 'desc' }, { id: 'asc' }],
    select: GAP,
  });
}

export interface GapNotification {
  /** The step reached: the number of messages sent. */
  notifications: number;
  notifiedAt?: string | null;
  /** As the workflow reports it: the message, and each removal. */
  result?: Prisma.InputJsonValue | null;
  notifyRequested?: boolean;
  state?: GapState;
}

/** The result of a gap notification, written by the workflow and read back by it. */
export function recordGapNotification(db: Database, author: AuditAuthor, key: string, input: GapNotification) {
  return writeChannels(db, author, () => 'Notification d’écart enregistrée', async (tx) => {
    if ((await tx.channelGap.count({ where: { key } })) === 0) throw new ApiError(404, 'not_found', 'Gap not found');
    const { notifiedAt, result, ...fields } = input;
    return tx.channelGap.update({
      where: { key },
      data: {
        ...fields,
        ...(notifiedAt !== undefined && { lastNotifiedAt: notifiedAt ? new Date(notifiedAt) : null }),
        ...(result !== undefined && { lastNotificationResult: result ?? Prisma.DbNull }),
      },
      select: GAP,
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Requests.
// ---------------------------------------------------------------------------------------------

export interface RequestInput {
  channelJid: string;
  requesterJid: string;
  phone?: string | null;
  requestedAt: string;
  state?: ChannelRequestState;
  decision?: RequestDecision | null;
  decidedBy?: RequestDecidedBy | null;
  decidedAt?: string | null;
  isConform?: boolean | null;
  reason?: string | null;
  isAfterRefusal?: boolean;
  previousRequests?: number;
  guardianId?: string | null;
}

/** A request created, or updated by its channel and requester. */
export function upsertRequests(db: Database, author: AuditAuthor, items: RequestInput[]) {
  return writeChannels(db, author, (count) => `Demandes enregistrées : ${count}`, async (tx) => {
    const channels = await channelIdsOf(tx, items.map(({ channelJid }) => channelJid));
    await refuseUnknownGuardians(tx, items.map(({ guardianId }) => guardianId));
    for (const { channelJid, requesterJid, requestedAt, decidedAt, phone, ...fields } of items) {
      const channelId = channels.get(channelJid) ?? '';
      const data = {
        ...fields,
        requestedAt: new Date(requestedAt),
        ...(decidedAt !== undefined && { decidedAt: decidedAt ? new Date(decidedAt) : null }),
        ...(phone !== undefined && { phone: phone && (storedPhone(phone) ?? phone) }),
      };
      await tx.channelRequest.upsert({
        where: { channelId_requesterJid: { channelId, requesterJid } },
        create: { channelId, requesterJid, ...data },
        update: data,
      });
    }
    return items.length;
  });
}

export const REQUEST = {
  id: true,
  requesterJid: true,
  phone: true,
  requestedAt: true,
  state: true,
  decision: true,
  decidedBy: true,
  decidedAt: true,
  isConform: true,
  reason: true,
  isAfterRefusal: true,
  previousRequests: true,
  channel: { select: { id: true, whatsappJid: true, name: true } },
  guardian: { select: { id: true, firstName: true, lastName: true } },
} as const satisfies Prisma.ChannelRequestSelect;

/** A person's requests on a channel, with the one waiting and an administrator's decision. */
export function requestsOf(db: Database, channelId: string, requesterJid?: string) {
  return db.channelRequest.findMany({
    where: { channelId, ...(requesterJid && { requesterJid }) },
    orderBy: [{ requestedAt: 'desc' }, { id: 'asc' }],
    select: REQUEST,
  });
}

// ---------------------------------------------------------------------------------------------
// Invitations and the year.
// ---------------------------------------------------------------------------------------------

/**
 * The members to invite to the members' channel: a parent of a member family, with a phone, never
 * invited; one message per phone, never to a phone already invited through another record.
 */
export async function toInvite(db: Database, now = new Date()) {
  const people = await db.guardian.findMany({
    where: { phone: { not: null }, family: { isNot: null } },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      phone: true,
      channelInvitedAt: true,
      family: { select: { memberships: { select: { status: true, schoolYear: { select: { firstYear: true } } } } } },
    },
  });
  const invitedPhones = new Set(people.filter(({ channelInvitedAt }) => channelInvitedAt).map(({ phone }) => phone));
  const byPhone = new Map<string, string[]>();
  for (const person of people) {
    if (!person.phone || invitedPhones.has(person.phone) || !person.family) continue;
    if (standingOf(person.family.memberships, now).quality === 'NON_MEMBER') continue;
    byPhone.set(person.phone, [...(byPhone.get(person.phone) ?? []), person.id]);
  }
  return [...byPhone].map(([phone, guardianIds]) => ({ phone, guardianIds }));
}

export function markInvited(db: Database, author: AuditAuthor, guardianIds: string[], invitedAt: string) {
  return writeChannels(db, author, (count) => `Invitations au canal des adhérents : ${count}`, async (tx) => {
    await refuseUnknownGuardians(tx, guardianIds);
    const { count } = await tx.guardian.updateMany({ where: { id: { in: guardianIds } }, data: { channelInvitedAt: new Date(invitedAt) } });
    return count;
  });
}

/** The year families join today, and the address of its membership form when it is set. */
export async function currentYear(db: Database, now = new Date()) {
  const [{ schoolYear, firstYear, helloAssoFormSlug }, { helloAssoOrganization }] = await Promise.all([membership(db, now), readSettings(db)]);
  return {
    schoolYear,
    firstYear,
    membershipUrl:
      helloAssoOrganization && helloAssoFormSlug
        ? `https://www.helloasso.com/associations/${encodeURIComponent(helloAssoOrganization)}/adhesions/${encodeURIComponent(helloAssoFormSlug)}`
        : null,
  };
}
