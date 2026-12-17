import { setTimeout as wait } from 'node:timers/promises';

/** The tables read, by the name this code gives them: their title in NocoDB and the columns used. */
export const TABLES = {
  years: { title: 'Réf - Années scolaires', columns: ['Libellé', 'Début', 'Cotisation', 'HelloAsso formSlug'] },
  schools: { title: 'Réf - Établissements', columns: ['Nom', 'Rattaché à'] },
  families: { title: 'CRM - Familles', columns: ['Nom du foyer', 'Notes'] },
  people: {
    title: 'CRM - Responsables',
    columns: ['Prénom', 'Nom', 'Email', 'Téléphone', 'Métier', 'Forum des métiers', 'Famille', 'Invitation WhatsApp'],
  },
  memberships: {
    title: 'CRM - Adhésions',
    columns: [
      'Réf. HelloAsso', 'Date', 'Statut', 'Mode de règlement', 'Tarif HelloAsso', 'Payé en ligne', 'Don', 'Chèque reçu',
      'Date réception chèque', 'Email payeur', 'Source', 'Commentaire', 'Famille', 'Année scolaire', 'Établissements',
    ],
  },
  mandates: {
    title: 'CRM - Mandats',
    columns: ['Fonction', 'Instance', 'Email de fonction', 'Notes', 'Responsable', 'Année scolaire', 'Établissement'],
  },
  meetings: { title: 'CRM - Événements', columns: ['Titre', 'Date', 'Type', 'Présents'] },
  duplicates: { title: 'CRM - Doublons', columns: ['Décision', 'Fiches'] },
  lists: {
    title: 'Élections - Listes',
    columns: [
      'Inscrits', 'Votants', 'Blancs ou nuls', 'Sièges à pourvoir', 'Sièges ALPE', 'Sièges FCPE', 'Sièges PEEP',
      'Sièges autres', 'Participation saisie (%)', 'Notes', 'Établissement', 'Année scolaire',
    ],
  },
  candidates: { title: 'Élections - Délégués', columns: ['Prénom', 'Nom', 'Rôle', 'Élu', 'Notes', 'Liste', 'Responsable'] },
  communities: { title: 'WhatsApp - Communautés', columns: ['Nom', 'Actif', 'JID WhatsApp', 'Notes', 'Établissement'] },
  channels: {
    title: 'WhatsApp - Canaux',
    columns: [
      'Nom', 'Traitement des demandes', 'Contrôle des membres', 'Notes', 'Type', 'Approbation requise', 'Participants',
      'Participants adhérents', 'Demandes en attente', 'JID WhatsApp', 'Communauté', 'Population attendue',
    ],
  },
  requests: {
    title: 'WhatsApp - Demandes',
    columns: [
      'Téléphone', 'Date demande', 'Statut', 'Décision', 'Décidée par', 'Date décision', 'Conforme', 'Motif',
      'Redemande après refus', 'Demandes précédentes', 'Identifiant WhatsApp', 'Canal', 'Responsable',
    ],
  },
  gaps: {
    title: 'WhatsApp - Écarts',
    columns: [
      'Téléphone', 'Nom WhatsApp', 'Motif', 'Statut', 'Admin du canal', 'Toujours présent', 'Première détection',
      'Dernière détection', 'Notes', 'Identifiant WhatsApp', 'Clé', 'Canal', 'Responsable', 'Notifications',
      'Dernière notification', 'Notifier',
    ],
  },
} as const;

export type TableName = keyof typeof TABLES;

export interface Row {
  id: string;
  fields: Readonly<Record<string, unknown>>;
}

export type NocoDb = Readonly<Record<TableName, Row[]>>;

export interface NocoOptions {
  url: string;
  token: string;
  base: string;
  fetch?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<unknown>;
}

const PAGE_SIZE = 100;
const ATTEMPTS = 6;

/** The base cannot be read whole: the run stops before writing anything. Never holds a value. */
export class NocoError extends Error {
  override name = 'NocoError';
}

interface Titled {
  id: string;
  title: string;
}

/**
 * Every table, with GET requests only. Tables and columns are looked up first: one since renamed
 * would read as empty everywhere, and a whole piece of history would be lost in silence.
 */
export async function readNocoDb(options: NocoOptions): Promise<NocoDb> {
  const { url, token, base, fetch: send = fetch, sleep = wait } = options;

  const read = async <T>(path: string, what: string): Promise<T> => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await send(new URL(url).origin + path, {
        headers: { 'xc-token': token, accept: 'application/json' },
        redirect: 'manual',
      }).catch(() => null);
      if (response?.ok) return (await response.json()) as T;
      await response?.body?.cancel();
      const isPassing = !response || response.status === 429 || response.status >= 500;
      if (!isPassing || attempt === ATTEMPTS) {
        throw new NocoError(`NocoDB did not give ${what}: ${response?.status ?? 'no answer'}`);
      }
      await sleep(1000 * 2 ** (attempt - 1));
    }
  };

  const tables = `/api/v3/meta/bases/${base}/tables`;
  const { list } = await read<{ list: Titled[] }>(tables, 'the tables of the base');
  const ids = new Map<string, string>(list.map(({ id, title }) => [title.normalize('NFC'), id]));
  const missing: string[] = Object.values(TABLES).flatMap(({ title }) => (ids.has(title) ? [] : [title]));
  if (missing.length === 0) {
    for (const { title, columns } of Object.values(TABLES)) {
      const { fields } = await read<{ fields: Titled[] }>(`${tables}/${ids.get(title)}`, `the columns of « ${title} »`);
      const known = new Set<string>(fields.map((field) => field.title.normalize('NFC')));
      missing.push(...columns.filter((column) => !known.has(column)).map((column) => `${title}.${column}`));
    }
  }
  if (missing.length > 0) throw new NocoError(`missing from the base: ${missing.join(', ')}`);

  const rowsOf = async (title: string): Promise<Row[]> => {
    const rows: Row[] = [];
    for (let page = 1; ; page += 1) {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), linksAsLtar: 'true' });
      const { records, next } = await read<{ records: { id: string | number; fields: Row['fields'] }[]; next?: string | null }>(
        `/api/v3/data/${base}/${ids.get(title)}/records?${query}`,
        `the rows of « ${title} »`,
      );
      rows.push(...records.map(({ id, fields }) => ({ id: String(id), fields })));
      if (!next || records.length === 0) return rows.sort((a, b) => Number(a.id) - Number(b.id));
    }
  };

  const source: Partial<Record<TableName, Row[]>> = {};
  for (const [name, { title }] of Object.entries(TABLES)) source[name as TableName] = await rowsOf(title);
  return source as NocoDb;
}

// ---------------------------------------------------------------------------------------------
// Values, as the API of NocoDB gives them.
// ---------------------------------------------------------------------------------------------

const MAX_TEXT = 5000;

/** A text without spaces around it, cut at the length the site takes. Null when empty. */
export function text(row: Row, column: string, maxLength = MAX_TEXT): string | null {
  const value = row.fields[column];
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  return String(value).trim().slice(0, maxLength).trim() || null;
}

/** A number, never negative: every one read is a count, a share or an amount. */
export function number(row: Row, column: string): number | null {
  const value = row.fields[column];
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function count(row: Row, column: string): number | null {
  const value = number(row, column);
  return value === null ? null : Math.round(value);
}

export function cents(row: Row, column: string): number | null {
  const value = number(row, column);
  return value === null ? null : Math.round(value * 100);
}

export const checked = (row: Row, column: string): boolean => row.fields[column] === true || row.fields[column] === 1;

/** « 2026-09-14 10:00:00+00:00 » as an instant; without an offset, NocoDB means UTC. */
export function instant(row: Row, column: string): string | null {
  const iso = text(row, column)?.replace(' ', 'T');
  if (!iso) return null;
  const hasZone = !iso.includes('T') || /(?:Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const date = new Date(hasZone ? iso : `${iso}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function day(row: Row, column: string): string | null {
  return text(row, column)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}

/** The records a link points to, one or several, whatever its kind. */
export function links(row: Row, column: string): string[] {
  const value = row.fields[column];
  const linked: unknown[] = Array.isArray(value) ? value : [value];
  return linked.flatMap((each) => {
    const id = (each as { id?: unknown } | null | undefined)?.id;
    return typeof id === 'string' || typeof id === 'number' ? [String(id)] : [];
  });
}

export const link = (row: Row, column: string): string | null => links(row, column)[0] ?? null;

/** A value read, and whether something was typed that the site would refuse. */
interface Checked {
  value: string | null;
  isUnreadable: boolean;
}

const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const MAX_EMAIL = 254;

export function email(row: Row, column: string): Checked {
  const typed = text(row, column);
  const isEmail = typed !== null && typed.length <= MAX_EMAIL && EMAIL.test(typed);
  return { value: isEmail ? typed.toLowerCase() : null, isUnreadable: typed !== null && !isEmail };
}

const MIN_PHONE_DIGITS = 9;
const MAX_PHONE = 30;

/** As typed: the site stores every phone in one form. */
export function phone(row: Row, column: string): Checked {
  const typed = text(row, column);
  const digits = typed?.replace(/\D/g, '').replace(/^00/, '') ?? '';
  const isPhone = typed !== null && typed.length <= MAX_PHONE && digits.length >= MIN_PHONE_DIGITS;
  return { value: isPhone ? typed : null, isUnreadable: typed !== null && !isPhone };
}
