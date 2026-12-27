import {
  writeWithAudit,
  type AuditAuthor,
  type AuditChange,
  type AuditRecorder,
  type Transaction,
} from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  AUTHORS,
  EMPTY_CONTENT,
  accountOf,
  checkContentFiles,
  recordUses,
  refuseUndescribedFiles,
  type ContentFiles,
} from './publication.js';
import type { RichContent } from './rich-content.js';

// Any constant, as long as nothing else locks with it.
const ACTIONS_LOCK = 2027_04;

/** Shown as a band on the page of the action. */
export const MAX_KEY_FIGURES = 4;

export interface KeyFigure {
  value: string;
  label: string;
  subLabel?: string | null;
}

/** Every field a person fills in, and how the audit log names it. */
const FIELDS = {
  name: 'nom',
  slug: 'adresse',
  summary: 'résumé',
  imageId: 'image',
  body: 'contenu',
  keyFigures: 'chiffres clés',
  contactEmails: 'adresses de contact',
} as const;

/** Values the log may keep. Contact addresses may name someone; the rest is free text. */
const LOGGED_VALUES: ReadonlySet<string> = new Set(['name', 'slug', 'imageId']);

export interface ActionInput {
  name: string;
  slug: string;
  summary: string;
  imageId: string | null;
  body: RichContent;
  keyFigures: KeyFigure[];
  contactEmails: string[];
}

export type NewAction = Partial<ActionInput> & Pick<ActionInput, 'name' | 'slug' | 'summary'>;

export const ACTION_INCLUDE = AUTHORS;
export type ActionRecord = Prisma.ContentActionGetPayload<{ include: typeof ACTION_INCLUDE }>;

const filesOf = (action: Pick<ActionInput, 'body' | 'imageId'>): ContentFiles => ({
  contents: [action.body],
  images: { imageId: action.imageId },
});

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

function currentInput(action: ActionRecord): ActionInput {
  return {
    name: action.name,
    slug: action.slug,
    summary: action.summary,
    imageId: action.imageId,
    body: action.body as unknown as RichContent,
    keyFigures: action.keyFigures as unknown as KeyFigure[],
    contactEmails: action.contactEmails,
  };
}

function writeActions<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ACTIONS_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

async function findAction(tx: Transaction, id: string): Promise<ActionRecord> {
  const action = await tx.contentAction.findUnique({ where: { id }, include: ACTION_INCLUDE });
  if (!action) throw new ApiError(404, 'not_found', 'Action not found');
  return action;
}

async function refuseIfTaken(tx: Transaction, slug: string, id?: string): Promise<void> {
  const taken = await tx.contentAction.count({ where: { slug, ...(id && { id: { not: id } }) } });
  if (taken > 0) throw new ApiError(400, 'slug_taken', 'slug: another action uses this address');
}

/** Spaces trimmed, case lowered, each address once. */
const cleanEmails = (emails: string[]) => [...new Set(emails.map((email) => email.trim().toLowerCase()))];

export function createAction(
  db: Database,
  author: AuditAuthor,
  input: NewAction,
): Promise<ActionRecord> {
  return writeActions(db, author, async (tx, audit) => {
    const fields: ActionInput = {
      imageId: null,
      body: EMPTY_CONTENT,
      keyFigures: [],
      contactEmails: [],
      ...input,
    };
    await refuseIfTaken(tx, fields.slug);
    const files = filesOf(fields);
    await checkContentFiles(tx, files);
    const last = await tx.contentAction.aggregate({ _max: { position: true } });
    const accountId = await accountOf(tx, author);
    const action = await tx.contentAction.create({
      data: {
        ...fields,
        body: asJson(fields.body),
        keyFigures: asJson(fields.keyFigures),
        contactEmails: cleanEmails(fields.contactEmails),
        position: (last._max.position ?? 0) + 1,
        createdById: accountId,
        updatedById: accountId,
      },
      include: ACTION_INCLUDE,
    });
    await recordUses(tx, 'ACTION', action.id, files);
    await audit.record({
      action: 'CREATE',
      objectType: 'ACTION',
      objectId: action.id,
      summary: 'Action créée',
    });
    return action;
  });
}

export function updateAction(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<ActionInput>,
): Promise<ActionRecord> {
  return writeActions(db, author, async (tx, audit) => {
    const before = await findAction(tx, id);
    const current = currentInput(before);
    const after: ActionInput = {
      ...current,
      ...input,
      ...(input.contactEmails && { contactEmails: cleanEmails(input.contactEmails) }),
    };
    const changed = (Object.keys(FIELDS) as (keyof ActionInput)[]).filter(
      (field) => JSON.stringify(after[field]) !== JSON.stringify(current[field]),
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    await refuseIfTaken(tx, after.slug, id);
    const files = filesOf(after);
    await checkContentFiles(tx, files);
    // A published action stays publishable at each save.
    if (before.state === 'PUBLISHED') await refuseUndescribedFiles(tx, files);

    const action = await tx.contentAction.update({
      where: { id },
      data: {
        ...after,
        body: asJson(after.body),
        keyFigures: asJson(after.keyFigures),
        updatedById: await accountOf(tx, author),
      },
      include: ACTION_INCLUDE,
    });
    await recordUses(tx, 'ACTION', id, files);
    await audit.record({
      action: 'UPDATE',
      objectType: 'ACTION',
      objectId: id,
      summary: `Action modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: current[field] as string | null, to: after[field] as string | null }
            : { field },
      ),
    });
    return action;
  });
}

export function moveAction(
  db: Database,
  author: AuditAuthor,
  id: string,
  direction: 'up' | 'down',
): Promise<ActionRecord> {
  return writeActions(db, author, async (tx, audit) => {
    const action = await findAction(tx, id);
    const isUp = direction === 'up';
    const neighbour = await tx.contentAction.findFirst({
      where: { position: isUp ? { lt: action.position } : { gt: action.position } },
      orderBy: { position: isUp ? 'desc' : 'asc' },
    });
    if (!neighbour) {
      audit.nothingToRecord();
      return action;
    }
    await tx.contentAction.update({ where: { id: neighbour.id }, data: { position: action.position } });
    const moved = await tx.contentAction.update({
      where: { id },
      data: { position: neighbour.position },
      include: ACTION_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'ACTION',
      objectId: id,
      summary: `Action ${isUp ? 'montée' : 'descendue'} d’une place`,
    });
    return moved;
  });
}

export function publishAction(
  db: Database,
  author: AuditAuthor,
  id: string,
  publishedAt: Date = new Date(),
): Promise<ActionRecord> {
  return writeActions(db, author, async (tx, audit) => {
    const before = await findAction(tx, id);
    await refuseUndescribedFiles(tx, filesOf(currentInput(before)));
    const action = await tx.contentAction.update({
      where: { id },
      data: { state: 'PUBLISHED', publishedAt, updatedById: await accountOf(tx, author) },
      include: ACTION_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'ACTION',
      objectId: id,
      summary: publishedAt > new Date() ? 'Action programmée' : 'Action publiée',
      changes: [
        {
          field: 'publishedAt',
          from: before.publishedAt?.toISOString() ?? null,
          to: publishedAt.toISOString(),
        },
      ],
    });
    return action;
  });
}

export function unpublishAction(
  db: Database,
  author: AuditAuthor,
  id: string,
): Promise<ActionRecord> {
  return writeActions(db, author, async (tx, audit) => {
    const before = await findAction(tx, id);
    if (before.state === 'DRAFT') {
      audit.nothingToRecord();
      return before;
    }
    const action = await tx.contentAction.update({
      where: { id },
      data: { state: 'DRAFT', publishedAt: null, updatedById: await accountOf(tx, author) },
      include: ACTION_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'ACTION',
      objectId: id,
      summary: 'Action repassée en brouillon',
    });
    return action;
  });
}

/** Its files are freed with it. */
export async function deleteAction(db: Database, author: AuditAuthor, id: string): Promise<void> {
  await writeActions(db, author, async (tx, audit) => {
    await findAction(tx, id);
    await tx.mediaUse.deleteMany({ where: { contentKind: 'ACTION', contentId: id } });
    await tx.contentAction.delete({ where: { id } });
    await audit.record({
      action: 'DELETE',
      objectType: 'ACTION',
      objectId: id,
      summary: 'Action supprimée',
    });
  });
}
