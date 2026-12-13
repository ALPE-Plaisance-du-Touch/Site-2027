import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { writeWithAudit, type AuditAuthor } from '../audit/audit.js';
import { requireStillAllowed } from '../auth/access.js';
import type { Database } from '../db.js';

/** The row of the secret HelloAsso puts in the address it calls. */
const SERVICE = 'helloasso';
const SECRET_BYTES = 32;

const hashOf = (secret: string) => createHash('sha256').update(secret).digest('hex');

/** The address HelloAsso is given: the public site relays `/api` to the backend. */
export const notificationUrl = (siteUrl: string, secret: string) => `${siteUrl}/api/helloasso/notifications/${secret}`;

/**
 * A new secret, replacing the previous one at once: the address must then be given to HelloAsso
 * again. It is returned this once; only its hash is kept, so a redeploy keeps it.
 */
export function renewSecret(db: Database, author: AuditAuthor): Promise<string> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await requireStillAllowed(tx, author, 'ADMIN');
    const secret = randomBytes(SECRET_BYTES).toString('base64url');
    const existed = (await tx.webhookSecret.count({ where: { id: SERVICE } })) > 0;
    await tx.webhookSecret.upsert({
      where: { id: SERVICE },
      create: { id: SERVICE, hash: hashOf(secret) },
      update: { hash: hashOf(secret), createdAt: new Date() },
    });
    await audit.record({
      action: existed ? 'UPDATE' : 'CREATE',
      objectType: 'WEBHOOK_SECRET',
      objectId: SERVICE,
      summary: existed ? 'Adresse de notification HelloAsso renouvelée' : 'Adresse de notification HelloAsso créée',
    });
    return secret;
  });
}

export async function secretCreatedAt(db: Database): Promise<Date | null> {
  return (await db.webhookSecret.findUnique({ where: { id: SERVICE }, select: { createdAt: true } }))?.createdAt ?? null;
}

/** Whether an address carries the secret: compared in constant time, refused when none is set. */
export async function isRightSecret(db: Database, secret: string): Promise<boolean> {
  const stored = await db.webhookSecret.findUnique({ where: { id: SERVICE }, select: { hash: true } });
  return stored !== null && timingSafeEqual(Buffer.from(stored.hash), Buffer.from(hashOf(secret)));
}
