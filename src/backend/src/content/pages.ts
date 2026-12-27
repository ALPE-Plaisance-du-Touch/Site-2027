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
const PAGES_LOCK = 2027_03;

/** Every field a person fills in, and how the audit log names it. */
const FIELDS = {
  title: 'titre',
  slug: 'adresse',
  parentId: 'page parente',
  lead: 'chapeau',
  body: 'contenu',
  seoDescription: 'description pour les moteurs de recherche',
  shareImageId: 'image de partage',
} as const;

/** Values the log may keep: the others are free text. */
const LOGGED_VALUES: ReadonlySet<string> = new Set(['title', 'slug', 'parentId', 'shareImageId']);

export interface PageInput {
  title: string;
  slug: string;
  parentId: string | null;
  lead: string | null;
  body: RichContent;
  seoDescription: string | null;
  shareImageId: string | null;
}

export type NewPage = Partial<PageInput> & Pick<PageInput, 'title' | 'slug'>;

export const PAGE_INCLUDE = AUTHORS;
export type PageRecord = Prisma.PageGetPayload<{ include: typeof PAGE_INCLUDE }>;

const filesOf = (page: Pick<PageInput, 'body' | 'shareImageId'>): ContentFiles => ({
  contents: [page.body],
  images: { shareImageId: page.shareImageId },
});

const bodyOf = (page: { body: Prisma.JsonValue }) => page.body as unknown as RichContent;

/** One write at a time: addresses and order depend on the sisters of a page. */
function writePages<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PAGES_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

async function findPage(tx: Transaction, id: string): Promise<PageRecord> {
  const page = await tx.page.findUnique({ where: { id }, include: PAGE_INCLUDE });
  if (!page) throw new ApiError(404, 'not_found', 'Page not found');
  return page;
}

async function refuseIfTaken(
  tx: Transaction,
  { slug, parentId }: Pick<PageInput, 'slug' | 'parentId'>,
  id?: string,
): Promise<void> {
  // Every write holds the lock, so nothing can take the address after this check.
  const taken = await tx.page.count({
    where: { slug, parentId, ...(id && { id: { not: id } }) },
  });
  if (taken > 0) {
    throw new ApiError(400, 'slug_taken', 'slug: another page under the same parent uses this address');
  }
}

/** The parent must exist, and must not be the page itself or one of its descendants. */
async function refuseWrongParent(tx: Transaction, parentId: string | null, id?: string): Promise<void> {
  let current = parentId;
  const seen = new Set<string>();
  while (current) {
    if (current === id || seen.has(current)) {
      throw new ApiError(400, 'invalid_parent', 'parentId: a page cannot be placed under itself');
    }
    seen.add(current);
    const parent = await tx.page.findUnique({ where: { id: current }, select: { parentId: true } });
    if (!parent) throw new ApiError(400, 'invalid_parent', 'parentId: this page does not exist');
    current = parent.parentId;
  }
}

async function lastPosition(tx: Transaction, parentId: string | null): Promise<number> {
  const last = await tx.page.aggregate({ where: { parentId }, _max: { position: true } });
  return last._max.position ?? 0;
}

export function createPage(db: Database, author: AuditAuthor, input: NewPage): Promise<PageRecord> {
  return writePages(db, author, async (tx, audit) => {
    const fields = {
      parentId: null,
      lead: null,
      seoDescription: null,
      shareImageId: null,
      body: EMPTY_CONTENT,
      ...input,
    };
    await refuseWrongParent(tx, fields.parentId);
    await refuseIfTaken(tx, fields);
    const files = filesOf(fields);
    await checkContentFiles(tx, files);
    const accountId = await accountOf(tx, author);
    const { body, ...others } = fields;
    const page = await tx.page.create({
      data: {
        ...others,
        body: body as unknown as Prisma.InputJsonValue,
        position: (await lastPosition(tx, fields.parentId)) + 1,
        createdById: accountId,
        updatedById: accountId,
      },
      include: PAGE_INCLUDE,
    });
    await recordUses(tx, 'PAGE', page.id, files);
    await audit.record({ action: 'CREATE', objectType: 'PAGE', objectId: page.id, summary: 'Page créée' });
    return page;
  });
}

export function updatePage(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<PageInput>,
): Promise<PageRecord> {
  return writePages(db, author, async (tx, audit) => {
    const before = await findPage(tx, id);
    const current: PageInput = { ...before, body: bodyOf(before) };
    const after: PageInput = { ...current, ...input };
    const same = (field: keyof PageInput) =>
      field === 'body'
        ? JSON.stringify(after.body) === JSON.stringify(current.body)
        : after[field] === current[field];
    const changed = (Object.keys(FIELDS) as (keyof PageInput)[]).filter((field) => !same(field));
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    const moved = after.parentId !== before.parentId;
    if (moved) await refuseWrongParent(tx, after.parentId, id);
    await refuseIfTaken(tx, after, id);
    const files = filesOf(after);
    await checkContentFiles(tx, files);
    // A published page stays publishable at each save.
    if (before.state === 'PUBLISHED') await refuseUndescribedFiles(tx, files);

    const { body, ...others } = input;
    const page = await tx.page.update({
      where: { id },
      data: {
        ...others,
        ...(body && { body: body as unknown as Prisma.InputJsonValue }),
        ...(moved && { position: (await lastPosition(tx, after.parentId)) + 1 }),
        updatedById: await accountOf(tx, author),
      },
      include: PAGE_INCLUDE,
    });
    await recordUses(tx, 'PAGE', id, files);
    await audit.record({
      action: 'UPDATE',
      objectType: 'PAGE',
      objectId: id,
      summary: `Page modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: current[field] as string | null, to: after[field] as string | null }
            : { field },
      ),
    });
    return page;
  });
}

/** Moves a page by one place among its sisters. */
export function movePage(
  db: Database,
  author: AuditAuthor,
  id: string,
  direction: 'up' | 'down',
): Promise<PageRecord> {
  return writePages(db, author, async (tx, audit) => {
    const page = await findPage(tx, id);
    const isUp = direction === 'up';
    const neighbour = await tx.page.findFirst({
      where: {
        parentId: page.parentId,
        position: isUp ? { lt: page.position } : { gt: page.position },
      },
      orderBy: { position: isUp ? 'desc' : 'asc' },
    });
    if (!neighbour) {
      audit.nothingToRecord();
      return page;
    }
    await tx.page.update({ where: { id: neighbour.id }, data: { position: page.position } });
    const moved = await tx.page.update({
      where: { id },
      data: { position: neighbour.position },
      include: PAGE_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'PAGE',
      objectId: id,
      summary: `Page ${isUp ? 'montée' : 'descendue'} d’une place`,
    });
    return moved;
  });
}

/** Publishes now, or at a later date: it is then scheduled. */
export function publishPage(
  db: Database,
  author: AuditAuthor,
  id: string,
  publishedAt: Date = new Date(),
): Promise<PageRecord> {
  return writePages(db, author, async (tx, audit) => {
    const before = await findPage(tx, id);
    const files = filesOf({ body: bodyOf(before), shareImageId: before.shareImageId });
    await refuseUndescribedFiles(tx, files);
    const page = await tx.page.update({
      where: { id },
      data: { state: 'PUBLISHED', publishedAt, updatedById: await accountOf(tx, author) },
      include: PAGE_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'PAGE',
      objectId: id,
      summary: publishedAt > new Date() ? 'Page programmée' : 'Page publiée',
      changes: [{ field: 'publishedAt', from: before.publishedAt?.toISOString() ?? null, to: publishedAt.toISOString() }],
    });
    return page;
  });
}

export function unpublishPage(db: Database, author: AuditAuthor, id: string): Promise<PageRecord> {
  return writePages(db, author, async (tx, audit) => {
    const before = await findPage(tx, id);
    if (before.state === 'DRAFT') {
      audit.nothingToRecord();
      return before;
    }
    const page = await tx.page.update({
      where: { id },
      data: { state: 'DRAFT', publishedAt: null, updatedById: await accountOf(tx, author) },
      include: PAGE_INCLUDE,
    });
    await audit.record({ action: 'UPDATE', objectType: 'PAGE', objectId: id, summary: 'Page repassée en brouillon' });
    return page;
  });
}

/** A page with children keeps them: move or delete them first. */
export async function deletePage(db: Database, author: AuditAuthor, id: string): Promise<void> {
  await writePages(db, author, async (tx, audit) => {
    await findPage(tx, id);
    if ((await tx.page.count({ where: { parentId: id } })) > 0) {
      throw new ApiError(409, 'page_has_children', 'Move or delete the pages under this one first');
    }
    await tx.mediaUse.deleteMany({ where: { contentKind: 'PAGE', contentId: id } });
    await tx.page.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'PAGE', objectId: id, summary: 'Page supprimée' });
  });
}

/** The address of each page, from the slugs of its ancestors. */
export async function pathsOf(db: Database): Promise<Map<string, string>> {
  const pages = await db.page.findMany({ select: { id: true, parentId: true, slug: true } });
  const byId = new Map(pages.map((page) => [page.id, page]));
  const paths = new Map<string, string>();
  const pathOf = (id: string): string => {
    const known = paths.get(id);
    if (known !== undefined) return known;
    const page = byId.get(id);
    if (!page) return '';
    const path = `${page.parentId ? pathOf(page.parentId) : ''}/${page.slug}`;
    paths.set(id, path);
    return path;
  };
  for (const { id } of pages) pathOf(id);
  return paths;
}

/** Pages in the order of the tree: each one followed by its children, with its depth. */
export function inTreeOrder<Page extends { id: string; parentId: string | null; position: number }>(
  pages: Page[],
): (Page & { depth: number })[] {
  const children = new Map<string | null, Page[]>();
  for (const page of pages) {
    const sisters = children.get(page.parentId) ?? [];
    sisters.push(page);
    children.set(page.parentId, sisters);
  }
  const ordered: (Page & { depth: number })[] = [];
  const visit = (parentId: string | null, depth: number) => {
    const sisters = (children.get(parentId) ?? []).sort((a, b) => a.position - b.position);
    for (const page of sisters) {
      ordered.push({ ...page, depth });
      visit(page.id, depth + 1);
    }
  };
  visit(null, 0);
  return ordered;
}
