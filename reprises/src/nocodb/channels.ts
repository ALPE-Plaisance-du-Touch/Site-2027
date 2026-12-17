import { importRows } from '../journal.ts';
import { byId, choice, isRecordKept, PAST_RETENTION, type Context } from './context.ts';
import { checked, count, instant, link, text, type Row } from './read.ts';

const JID = 'JID WhatsApp';
const PARTICIPANT = 'Identifiant WhatsApp';
const MAX_LINE = 200;
const MAX_PHONE = 40;
const MAX_NOTIFICATIONS = 20;
const NO_IDENTIFIER = 'no WhatsApp identifier';

/**
 * In the journal, for a row the site answers without an id: its WhatsApp identifier may hold a
 * phone number, so neither the journal nor the report ever gets it.
 */
const WRITTEN = 'written';

const KIND = { Communauté: 'COMMUNITY', Annonces: 'ANNOUNCEMENTS', Canal: 'CHANNEL' } as const;
const POPULATION = {
  Tous: 'EVERYONE',
  Adhérents: 'MEMBERS',
  CA: 'BOARD',
  Bureau: 'BUREAU',
  'Têtes de liste': 'HEADS_OF_LIST',
} as const;
const HANDLING = {
  Libre: 'FREE',
  Manuelle: 'MANUAL',
  'Accepter si conforme': 'ACCEPT_IF_CONFORM',
  'Accepter ou refuser': 'ACCEPT_OR_REFUSE',
} as const;
const REQUEST_STATE = { 'À traiter': 'TO_HANDLE', Traitée: 'HANDLED', Retirée: 'WITHDRAWN' } as const;
const DECISION = { Acceptée: 'ACCEPTED', Refusée: 'REFUSED' } as const;
const DECIDED_BY = { Bot: 'BOT', Admin: 'ADMIN' } as const;
const REASON = {
  'Inconnu du CRM': 'UNKNOWN',
  'Famille non adhérente': 'NOT_MEMBER',
  'Pas de mandat (CA)': 'NO_MANDATE',
  'Pas au Bureau': 'NOT_BUREAU',
  'Pas tête de liste': 'NOT_HEAD_OF_LIST',
} as const;
const GAP_STATE = {
  'À traiter': 'TO_HANDLE',
  Relancé: 'REMINDED',
  Toléré: 'TOLERATED',
  Retiré: 'REMOVED',
  Régularisé: 'REGULARISED',
} as const;

/** Communities and channels with their settings, then requests and gaps. */
export async function importChannels(context: Context): Promise<void> {
  const { source } = context;
  const communities = source.communities.filter(identified(context, 'communities'));
  const channels = source.channels.filter(identified(context, 'channels'));

  // All followed at first: the site lists only the channels of an active community.
  await importCommunities(context, communities);
  await importSettings(context, channels);
  await importRequests(context);
  await importGaps(context);
  await stopCommunities(context, communities);
}

/** Keeps the rows with an identifier and a name, without which the site knows nothing of them. */
function identified({ report }: Context, kind: string) {
  return (row: Row) => {
    if (text(row, JID) && text(row, 'Nom')) return true;
    report.leave(kind, NO_IDENTIFIER);
    report.list(kind, row.id, NO_IDENTIFIER);
    return false;
  };
}

const communityOf = (row: Row) => ({ jid: text(row, JID, MAX_LINE), name: text(row, 'Nom', MAX_LINE) });

async function importCommunities({ site, journal, report }: Context, rows: Row[]): Promise<void> {
  await importRows({
    kind: 'communities',
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const school = link(row, 'Établissement');
      const schoolId = school ? journal.get('schools', school) : undefined;
      if (school && !schoolId) report.list('communities', row.id, 'school left out: not on the site');
      const item = { ...communityOf(row), isActive: true, notes: text(row, 'Notes'), ...(schoolId && { schoolId }) };
      await site.post('/api/channels/communities', { items: [item] });
      return { outcome: 'created', siteId: WRITTEN };
    },
  });
}

async function stopCommunities({ site, journal, report }: Context, rows: Row[]): Promise<void> {
  await importRows({
    kind: 'communities not followed',
    rows: rows.filter((row) => !checked(row, 'Actif') && journal.get('communities', row.id)),
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      await site.post('/api/channels/communities', { items: [{ ...communityOf(row), isActive: false }] });
      return { outcome: 'updated', siteId: WRITTEN };
    },
  });
}

async function importSettings({ source, site, journal, report }: Context, rows: Row[]): Promise<void> {
  const communities = byId(source, 'communities');
  await importRows({
    kind: 'channels',
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const communityId = link(row, 'Communauté') ?? '';
      const community = journal.get('communities', communityId) ? communities.get(communityId) : undefined;
      const item = {
        jid: text(row, JID, MAX_LINE),
        name: text(row, 'Nom', MAX_LINE),
        communityJid: community ? text(community, JID, MAX_LINE) : null,
        kind: choice(row, 'Type', KIND) ?? null,
        approvalRequired: checked(row, 'Approbation requise'),
        participants: count(row, 'Participants'),
        memberParticipants: count(row, 'Participants adhérents'),
        pendingRequests: count(row, 'Demandes en attente'),
      };
      await site.post('/api/channels/sync', { items: [item] });
      return { outcome: 'created', siteId: WRITTEN };
    },
  });

  const kind = 'channel settings';
  const toSet = rows.filter(({ id }) => journal.get('channels', id));
  if (toSet.every(({ id }) => journal.get(kind, id))) return;
  const { items } = await site.get<{ items: { id: string; whatsappJid: string }[] }>('/api/channels');
  const ids = new Map(items.map(({ id, whatsappJid }) => [whatsappJid, id]));
  await importRows({
    kind,
    rows: toSet,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const id = ids.get(text(row, JID, MAX_LINE)!);
      if (!id) throw new Error(`channel ${row.id} was written but the site does not list it`);
      const population = choice(row, 'Population attendue', POPULATION);
      const requestHandling = choice(row, 'Traitement des demandes', HANDLING);
      if (!population) report.list(kind, row.id, 'no population: EVERYONE, as the site sets it');
      await site.patch(`/api/channels/${id}`, {
        ...(population && { population }),
        ...(requestHandling && { requestHandling }),
        isMonitored: checked(row, 'Contrôle des membres'),
        notes: text(row, 'Notes'),
      });
      return { outcome: 'updated', siteId: id };
    },
  });
}

/** The identifier of a row's channel, when that channel is on the site. */
function channelLookup({ source, journal }: Context) {
  const channels = byId(source, 'channels');
  return (row: Row) => {
    const id = link(row, 'Canal') ?? '';
    const channel = journal.get('channels', id) ? channels.get(id) : undefined;
    return channel ? text(channel, JID, MAX_LINE) : null;
  };
}

/** Requests: the site keeps the latest of each person on each channel, and how many came before. */
async function importRequests(context: Context): Promise<void> {
  const { source, site, journal, report, now } = context;
  const kind = 'requests';
  const channelOf = channelLookup(context);
  const latest = new Map<string, Row>();
  for (const row of source.requests) {
    const channel = channelOf(row);
    const requester = text(row, PARTICIPANT, MAX_LINE);
    const requestedAt = instant(row, 'Date demande') ?? instant(row, 'CreatedAt');
    if (!channel || !requester || !requestedAt) {
      report.leave(kind, 'no channel, WhatsApp identifier or date');
      report.list(kind, row.id, 'no channel, WhatsApp identifier or date');
    } else if (!isRecordKept(instant(row, 'Date décision') ?? requestedAt, now)) {
      report.leave(kind, PAST_RETENTION);
    } else {
      const key = `${channel} ${requester}`;
      const known = latest.get(key);
      const knownAt = known && (instant(known, 'Date demande') ?? instant(known, 'CreatedAt'));
      if (known) report.leave(kind, 'an earlier one of the same person on the same channel');
      if (!knownAt || requestedAt >= knownAt) latest.set(key, row);
    }
  }

  await importRows({
    kind,
    rows: [...latest.values()],
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const guardianId = journal.get('people', link(row, 'Responsable') ?? '');
      const item = {
        channelJid: channelOf(row),
        requesterJid: text(row, PARTICIPANT, MAX_LINE),
        phone: text(row, 'Téléphone', MAX_PHONE),
        requestedAt: instant(row, 'Date demande') ?? instant(row, 'CreatedAt'),
        state: choice(row, 'Statut', REQUEST_STATE) ?? 'TO_HANDLE',
        decision: choice(row, 'Décision', DECISION) ?? null,
        decidedBy: choice(row, 'Décidée par', DECIDED_BY) ?? null,
        decidedAt: instant(row, 'Date décision'),
        isConform: checked(row, 'Conforme'),
        reason: text(row, 'Motif'),
        isAfterRefusal: checked(row, 'Redemande après refus'),
        previousRequests: count(row, 'Demandes précédentes') ?? 0,
        guardianId: guardianId ?? null,
      };
      await site.post('/api/channels/requests', { items: [item] });
      return { outcome: 'created', siteId: WRITTEN };
    },
  });
}

async function importGaps(context: Context): Promise<void> {
  const { source, site, journal, report, now } = context;
  const kind = 'gaps';
  const channelOf = channelLookup(context);
  const lastSeenOf = (row: Row) => instant(row, 'Dernière détection') ?? instant(row, 'Première détection') ?? instant(row, 'CreatedAt');
  const rows = source.gaps.filter((row) => {
    const lastSeen = lastSeenOf(row);
    if (!channelOf(row) || !text(row, 'Clé') || !text(row, PARTICIPANT) || !choice(row, 'Motif', REASON) || !lastSeen) {
      report.leave(kind, 'no channel, WhatsApp identifier, reason or date');
      report.list(kind, row.id, 'no channel, WhatsApp identifier, reason or date');
      return false;
    }
    if (isRecordKept(lastSeen, now)) return true;
    report.leave(kind, PAST_RETENTION);
    return false;
  });

  await importRows({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const key = text(row, 'Clé', MAX_LINE)!;
      const lastSeen = lastSeenOf(row)!;
      const firstSeen = instant(row, 'Première détection') ?? lastSeen;
      const item = {
        key,
        channelJid: channelOf(row),
        participantJid: text(row, PARTICIPANT, MAX_LINE),
        phone: text(row, 'Téléphone', MAX_PHONE),
        whatsappName: text(row, 'Nom WhatsApp', MAX_LINE),
        reason: choice(row, 'Motif', REASON),
        state: choice(row, 'Statut', GAP_STATE) ?? 'TO_HANDLE',
        isChannelAdmin: checked(row, 'Admin du canal'),
        isStillPresent: checked(row, 'Toujours présent'),
        notes: text(row, 'Notes'),
        guardianId: journal.get('people', link(row, 'Responsable') ?? '') ?? null,
        notifyRequested: checked(row, 'Notifier'),
      };
      // The site takes the first date from the creation and the last one from each update.
      if (firstSeen < lastSeen) await site.post('/api/channels/gaps', { items: [{ ...item, seenAt: firstSeen }] });
      await site.post('/api/channels/gaps', { items: [{ ...item, seenAt: lastSeen }] });

      const notifications = count(row, 'Notifications') ?? 0;
      if (notifications > 0) {
        await site.post(`/api/channels/gaps/${encodeURIComponent(key)}/notification`, {
          notifications: Math.min(notifications, MAX_NOTIFICATIONS),
          notifiedAt: instant(row, 'Dernière notification'),
        });
      }
      return { outcome: 'created', siteId: WRITTEN };
    },
  });
}
