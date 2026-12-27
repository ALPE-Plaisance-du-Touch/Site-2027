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
const NEWS_LOCK = 2027_05;

/** Every field a person fills in, and how the audit log names it. */
const FIELDS = {
  title: 'titre',
  slug: 'adresse',
  lead: 'chapeau',
  body: 'contenu',
  coverImageId: 'image à la une',
  actionIds: 'catégories',
  schoolIds: 'établissements',
} as const;

/** Values the log may keep: the rest is free text. */
const LOGGED_VALUES: ReadonlySet<string> = new Set(['title', 'slug', 'coverImageId']);

export interface NewsInput {
  title: string;
  slug: string;
  lead: string | null;
  body: RichContent;
  coverImageId: string | null;
  actionIds: string[];
  schoolIds: string[];
}

export type NewNews = Partial<NewsInput> & Pick<NewsInput, 'title' | 'slug'>;

export const NEWS_INCLUDE = {
  ...AUTHORS,
  actions: { select: { id: true, name: true, slug: true }, orderBy: { position: 'asc' } },
  schools: { select: { id: true, shortName: true, slug: true }, orderBy: { shortName: 'asc' } },
} as const;
export type NewsRecord = Prisma.NewsGetPayload<{ include: typeof NEWS_INCLUDE }>;

const filesOf = (news: Pick<NewsInput, 'body' | 'coverImageId'>): ContentFiles => ({
  contents: [news.body],
  images: { coverImageId: news.coverImageId },
});

function currentInput(news: NewsRecord): NewsInput {
  return {
    title: news.title,
    slug: news.slug,
    lead: news.lead,
    body: news.body as unknown as RichContent,
    coverImageId: news.coverImageId,
    actionIds: news.actions.map(({ id }) => id),
    schoolIds: news.schools.map(({ id }) => id),
  };
}

function writeNews<Result>(
  db: Database,
  author: AuditAuthor,
  write: (tx: Transaction, audit: AuditRecorder) => Promise<Result>,
): Promise<Result> {
  return writeWithAudit(db, author, async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${NEWS_LOCK}::bigint)`;
    return write(tx, audit);
  });
}

async function findNews(tx: Transaction, id: string): Promise<NewsRecord> {
  const news = await tx.news.findUnique({ where: { id }, include: NEWS_INCLUDE });
  if (!news) throw new ApiError(404, 'not_found', 'News item not found');
  return news;
}

async function refuseIfTaken(tx: Transaction, slug: string, id?: string): Promise<void> {
  const taken = await tx.news.count({ where: { slug, ...(id && { id: { not: id } }) } });
  if (taken > 0) throw new ApiError(400, 'slug_taken', 'slug: another news item uses this address');
}

/** Each one once, and each one known. */
async function checkLinks(tx: Transaction, input: Pick<NewsInput, 'actionIds' | 'schoolIds'>) {
  const actionIds = [...new Set(input.actionIds)];
  const schoolIds = [...new Set(input.schoolIds)];
  const [actions, schools] = await Promise.all([
    tx.contentAction.count({ where: { id: { in: actionIds } } }),
    tx.school.count({ where: { id: { in: schoolIds } } }),
  ]);
  if (actions !== actionIds.length) throw new ApiError(400, 'invalid_link', 'actionIds: unknown action');
  if (schools !== schoolIds.length) throw new ApiError(400, 'invalid_link', 'schoolIds: unknown school');
  return { actionIds, schoolIds };
}

const linksOf = ({ actionIds, schoolIds }: Pick<NewsInput, 'actionIds' | 'schoolIds'>) => ({
  actions: { set: actionIds.map((id) => ({ id })) },
  schools: { set: schoolIds.map((id) => ({ id })) },
});

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

export function createNews(db: Database, author: AuditAuthor, input: NewNews): Promise<NewsRecord> {
  return writeNews(db, author, async (tx, audit) => {
    const fields: NewsInput = {
      lead: null,
      body: EMPTY_CONTENT,
      coverImageId: null,
      actionIds: [],
      schoolIds: [],
      ...input,
    };
    await refuseIfTaken(tx, fields.slug);
    const links = await checkLinks(tx, fields);
    const files = filesOf(fields);
    await checkContentFiles(tx, files);
    const accountId = await accountOf(tx, author);
    const news = await tx.news.create({
      data: {
        title: fields.title,
        slug: fields.slug,
        lead: fields.lead,
        body: asJson(fields.body),
        coverImageId: fields.coverImageId,
        actions: { connect: links.actionIds.map((id) => ({ id })) },
        schools: { connect: links.schoolIds.map((id) => ({ id })) },
        createdById: accountId,
        updatedById: accountId,
      },
      include: NEWS_INCLUDE,
    });
    await recordUses(tx, 'NEWS', news.id, files);
    await audit.record({ action: 'CREATE', objectType: 'NEWS', objectId: news.id, summary: 'Actualité créée' });
    return news;
  });
}

export function updateNews(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<NewsInput>,
): Promise<NewsRecord> {
  return writeNews(db, author, async (tx, audit) => {
    const before = await findNews(tx, id);
    const current = currentInput(before);
    const after: NewsInput = { ...current, ...input };
    const sameSet = (left: string[], right: string[]) =>
      JSON.stringify([...new Set(left)].sort()) === JSON.stringify([...new Set(right)].sort());
    const changed = (Object.keys(FIELDS) as (keyof NewsInput)[]).filter((field) =>
      field === 'actionIds' || field === 'schoolIds'
        ? !sameSet(after[field], current[field])
        : JSON.stringify(after[field]) !== JSON.stringify(current[field]),
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    await refuseIfTaken(tx, after.slug, id);
    const links = await checkLinks(tx, after);
    const files = filesOf(after);
    await checkContentFiles(tx, files);
    // A published news item stays publishable at each save.
    if (before.state === 'PUBLISHED') await refuseUndescribedFiles(tx, files);

    const news = await tx.news.update({
      where: { id },
      data: {
        title: after.title,
        slug: after.slug,
        lead: after.lead,
        body: asJson(after.body),
        coverImageId: after.coverImageId,
        ...linksOf(links),
        updatedById: await accountOf(tx, author),
      },
      include: NEWS_INCLUDE,
    });
    await recordUses(tx, 'NEWS', id, files);
    await audit.record({
      action: 'UPDATE',
      objectType: 'NEWS',
      objectId: id,
      summary: `Actualité modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: current[field] as string | null, to: after[field] as string | null }
            : { field },
      ),
    });
    return news;
  });
}

export function publishNews(
  db: Database,
  author: AuditAuthor,
  id: string,
  publishedAt: Date = new Date(),
): Promise<NewsRecord> {
  return writeNews(db, author, async (tx, audit) => {
    const before = await findNews(tx, id);
    await refuseUndescribedFiles(tx, filesOf(currentInput(before)));
    const news = await tx.news.update({
      where: { id },
      data: { state: 'PUBLISHED', publishedAt, updatedById: await accountOf(tx, author) },
      include: NEWS_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'NEWS',
      objectId: id,
      summary: publishedAt > new Date() ? 'Actualité programmée' : 'Actualité publiée',
      changes: [
        { field: 'publishedAt', from: before.publishedAt?.toISOString() ?? null, to: publishedAt.toISOString() },
      ],
    });
    return news;
  });
}

export function unpublishNews(db: Database, author: AuditAuthor, id: string): Promise<NewsRecord> {
  return writeNews(db, author, async (tx, audit) => {
    const before = await findNews(tx, id);
    if (before.state === 'DRAFT') {
      audit.nothingToRecord();
      return before;
    }
    const news = await tx.news.update({
      where: { id },
      data: { state: 'DRAFT', publishedAt: null, updatedById: await accountOf(tx, author) },
      include: NEWS_INCLUDE,
    });
    await audit.record({
      action: 'UPDATE',
      objectType: 'NEWS',
      objectId: id,
      summary: 'Actualité repassée en brouillon',
    });
    return news;
  });
}

/** Its files are freed with it. */
export async function deleteNews(db: Database, author: AuditAuthor, id: string): Promise<void> {
  await writeNews(db, author, async (tx, audit) => {
    await findNews(tx, id);
    await tx.mediaUse.deleteMany({ where: { contentKind: 'NEWS', contentId: id } });
    await tx.news.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'NEWS', objectId: id, summary: 'Actualité supprimée' });
  });
}
