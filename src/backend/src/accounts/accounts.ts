import { randomUUID } from 'node:crypto';
import {
  writeWithAudit,
  type AuditAuthor,
  type AuditChange,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import { revokeTokens } from '../auth/api-token.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { Prisma, type Role, type User } from '../generated/prisma/client.js';

// Any constant, as long as nothing else locks with it.
const ACCOUNTS_LOCK = 2027_01;

const ROLE_LABEL: Record<Role, string> = {
  READER: 'Lecteur',
  EDITOR: 'Éditeur',
  ADMIN: 'Admin technique',
};

export interface AccountInput {
  name: string;
  email: string;
  role: Role;
  /** The person behind the account, whose mandates give it rights. */
  guardianId?: string | null;
}

/**
 * A write on accounts, one at a time: two simultaneous requests could otherwise each see the
 * other's administrator and remove both.
 */
export function writeAccounts<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ACCOUNTS_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

export async function isLastActiveAdmin(tx: Transaction, account: User): Promise<boolean> {
  if (account.role !== 'ADMIN' || account.disabledAt) return false;
  const others = await tx.user.count({
    where: { role: 'ADMIN', disabledAt: null, id: { not: account.id } },
  });
  return others === 0;
}

async function findAccount(tx: Transaction, id: string): Promise<User> {
  const account = await tx.user.findUnique({ where: { id } });
  if (!account) throw new ApiError(404, 'not_found', 'Account not found');
  return account;
}

async function refuseIfLastAdmin(tx: Transaction, account: User): Promise<void> {
  if (await isLastActiveAdmin(tx, account)) {
    throw new ApiError(409, 'last_administrator', 'At least one administrator must remain');
  }
}

/** The database decides whether an address is taken: checking first would leave a gap. */
async function refuseIfEmailTaken<Result>(write: Promise<Result>): Promise<Result> {
  try {
    return await write;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'email_taken', 'Another account uses this e-mail address');
    }
    throw error;
  }
}

async function refuseWrongGuardian(
  tx: Transaction,
  guardianId: string | null,
  accountId?: string,
): Promise<void> {
  if (!guardianId) return;
  if ((await tx.guardian.count({ where: { id: guardianId } })) === 0) {
    throw new ApiError(409, 'unknown_reference', 'This person does not exist');
  }
  const holder = await tx.user.findUnique({ where: { guardianId }, select: { id: true } });
  if (holder && holder.id !== accountId) {
    throw new ApiError(409, 'guardian_taken', 'Another account is linked to this person');
  }
}

/** Closes every session, and voids the links already sent to its address. */
export async function closeSessions(tx: Transaction, { id, email }: Pick<User, 'id' | 'email'>): Promise<void> {
  await tx.session.deleteMany({ where: { userId: id } });
  await tx.verification.deleteMany({
    where: { value: { contains: `"email":${JSON.stringify(email)}` } },
  });
}

/**
 * Closes every open door of an account: sessions, links already sent to its address, and API
 * tokens. For good: enabling the account again does not bring them back.
 */
async function closeAccess(
  tx: Transaction,
  audit: AuditRecorder,
  account: User,
): Promise<void> {
  await closeSessions(tx, account);
  await revokeTokens(tx, audit, { ownerId: account.id });
}

export function createAccount(
  db: Database,
  author: AuditAuthor,
  { name, email, role, guardianId = null }: AccountInput,
): Promise<User> {
  return refuseIfEmailTaken(
    writeAccounts(db, author, async (tx, audit) => {
      await refuseWrongGuardian(tx, guardianId);
      const account = await tx.user.create({
        data: {
          id: randomUUID(),
          name,
          email: email.toLowerCase(),
          // There is no password to take over, and Google only links a verified address.
          emailVerified: true,
          role,
          guardianId,
          origin: 'ADMINISTRATOR',
        },
      });
      await audit.record({
        action: 'CREATE',
        objectType: 'ACCOUNT',
        objectId: account.id,
        summary: `Compte créé avec le rôle ${ROLE_LABEL[role]}`,
        ...(guardianId && { changes: [{ field: 'guardianId', from: null, to: guardianId }] }),
      });
      return account;
    }),
  );
}

export function updateAccount(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<AccountInput>,
): Promise<User> {
  return refuseIfEmailTaken(
    writeAccounts(db, author, async (tx, audit) => {
      const before = await findAccount(tx, id);
      const name = input.name ?? before.name;
      const email = input.email?.toLowerCase() ?? before.email;
      const role = input.role ?? before.role;
      const { guardianId } = { ...before, ...input };

      const changes: AuditChange[] = [];
      const done: string[] = [];
      if (name !== before.name) {
        changes.push({ field: 'name' });
        done.push('nom modifié');
      }
      if (email !== before.email) {
        changes.push({ field: 'email' });
        done.push('adresse e-mail modifiée');
      }
      if (role !== before.role) {
        if (role !== 'ADMIN') await refuseIfLastAdmin(tx, before);
        changes.push({ field: 'role', from: before.role, to: role });
        done.push(`rôle changé (${ROLE_LABEL[before.role]} → ${ROLE_LABEL[role]})`);
      }
      if (guardianId !== before.guardianId) {
        await refuseWrongGuardian(tx, guardianId, id);
        changes.push({ field: 'guardianId', from: before.guardianId, to: guardianId });
        done.push(guardianId ? 'lié à une personne' : 'délié de sa personne');
      }
      if (changes.length === 0) {
        audit.nothingToRecord();
        return before;
      }

      if (email !== before.email) {
        // Whoever holds the former address must not keep a way in.
        await closeAccess(tx, audit, before);
        await tx.account.deleteMany({ where: { userId: id } });
      }
      const account = await tx.user.update({
        where: { id },
        data: { name, email, role, guardianId },
      });
      await audit.record({
        action: 'UPDATE',
        objectType: 'ACCOUNT',
        objectId: id,
        summary: `Compte modifié : ${done.join(', ')}`,
        changes,
      });
      return account;
    }),
  );
}

export function disableAccount(db: Database, author: AuditAuthor, id: string): Promise<User> {
  return writeAccounts(db, author, async (tx, audit) => {
    const before = await findAccount(tx, id);
    if (before.disabledAt) {
      audit.nothingToRecord();
      return before;
    }
    await refuseIfLastAdmin(tx, before);
    await closeAccess(tx, audit, before);
    const account = await tx.user.update({ where: { id }, data: { disabledAt: new Date() } });
    await audit.record({
      action: 'DISABLE',
      objectType: 'ACCOUNT',
      objectId: id,
      summary: 'Compte désactivé',
    });
    return account;
  });
}

export function enableAccount(db: Database, author: AuditAuthor, id: string): Promise<User> {
  return writeAccounts(db, author, async (tx, audit) => {
    const before = await findAccount(tx, id);
    if (!before.disabledAt) {
      audit.nothingToRecord();
      return before;
    }
    const account = await tx.user.update({
      where: { id },
      // Inactivity counts from here: the next purge would otherwise disable it again.
      data: { disabledAt: null, activeSince: new Date() },
    });
    await audit.record({
      action: 'ENABLE',
      objectType: 'ACCOUNT',
      objectId: id,
      summary: 'Compte réactivé',
    });
    return account;
  });
}

export function deleteAccount(db: Database, author: AuditAuthor, id: string): Promise<void> {
  return writeAccounts(db, author, async (tx, audit) => {
    const account = await findAccount(tx, id);
    await refuseIfLastAdmin(tx, account);
    if (!account.disabledAt) {
      throw new ApiError(409, 'account_active', 'Disable the account before deleting it');
    }
    await closeAccess(tx, audit, account);
    await tx.user.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'ACCOUNT',
      objectId: id,
      summary: 'Compte supprimé',
    });
  });
}

/** Everything stored about a person, for their right of access. Secrets are left out. */
export async function exportAccount(db: Database, id: string) {
  const account = await db.user.findUnique({
    where: { id },
    include: {
      sessions: { select: { createdAt: true, expiresAt: true } },
      accounts: { select: { providerId: true, accountId: true, scope: true, createdAt: true } },
      apiTokens: { omit: { hash: true, ownerId: true } },
      guardian: { include: { mandates: true } },
    },
  });
  if (!account) throw new ApiError(404, 'not_found', 'Account not found');

  const { sessions, accounts, apiTokens, guardian, ...fields } = account;
  const authorIds = [id, ...apiTokens.map((token) => token.id)];
  const auditLog = await db.auditLog.findMany({
    where: { OR: [{ authorId: { in: authorIds } }, { objectType: 'ACCOUNT', objectId: id }] },
    orderBy: { id: 'asc' },
    select: { createdAt: true, action: true, objectType: true, objectId: true, summary: true },
  });
  return { account: fields, guardian, sessions, linkedSignIns: accounts, apiTokens, auditLog };
}
