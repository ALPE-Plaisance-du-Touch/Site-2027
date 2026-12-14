import type { Database } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';

export const AUDIT_ACTIONS = [
  'SIGN_IN',
  'SIGN_OUT',
  'CREATE',
  'UPDATE',
  'DISABLE',
  'ENABLE',
  'DELETE',
  'REVOKE',
  'END',
] as const;
export const AUDIT_OBJECT_TYPES = [
  'ACCOUNT',
  'API_TOKEN',
  'SCHOOL_YEAR',
  'SCHOOL',
  'GUARDIAN',
  'FAMILY',
  'MEMBERSHIP',
  'PROPOSED_CHANGE',
  'HELLOASSO_NOTIFICATION',
  'WEBHOOK_SECRET',
  'DUPLICATE_GROUP',
  'ELECTORAL_LIST',
  'CHANNEL',
  'ATTENDANCE',
  'ANNUAL_ARCHIVE',
  'RETENTION',
  'MANDATE',
  'MEDIA',
  'PAGE',
  'ACTION',
  'NEWS',
  'PLACE',
  'REDIRECT',
  'EVENT',
  'SETTINGS',
  'CONTACT_MESSAGE',
] as const;

export type Transaction = Prisma.TransactionClient;

export type AuditAuthor = { type: 'ACCOUNT' | 'TOKEN'; id: string } | { type: 'SYSTEM' };

/** A changed field. Values are left out when they are personal data. */
export type AuditChange = { field: string; from?: string | null; to?: string | null };

/**
 * One line of the log. It outlives the people it mentions, so it holds identifiers only:
 * never a name or an e-mail address, in the summary or in the changes.
 */
export interface AuditEntry {
  action: (typeof AUDIT_ACTIONS)[number];
  objectType: (typeof AUDIT_OBJECT_TYPES)[number];
  objectId: string;
  /** In French: shown as is to administrators. */
  summary: string;
  changes?: AuditChange[];
}

export async function recordAudit(
  db: Transaction,
  author: AuditAuthor,
  { changes, ...entry }: AuditEntry,
): Promise<void> {
  await db.auditLog.create({
    data: {
      ...entry,
      ...(changes && { changes }),
      authorType: author.type,
      authorId: author.type === 'SYSTEM' ? null : author.id,
    },
  });
}

export interface AuditRecorder {
  record(entry: AuditEntry): Promise<void>;
  /** States that nothing was written, so there is nothing to record. */
  nothingToRecord(): void;
}

/**
 * The way to write to the database. The change and its trace share one transaction: both exist
 * or neither does, and a write that records nothing is rolled back.
 */
export function writeWithAudit<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return db.$transaction(async (tx) => {
    let isAccountedFor = false;
    const result = await write(tx, {
      record: async (entry) => {
        await recordAudit(tx, author, entry);
        isAccountedFor = true;
      },
      nothingToRecord: () => {
        isAccountedFor = true;
      },
    });
    if (!isAccountedFor) throw new Error('Write rolled back: no audit entry was recorded');
    return result;
  });
}
