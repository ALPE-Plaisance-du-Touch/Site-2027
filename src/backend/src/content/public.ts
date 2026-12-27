import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import type { Page, Prisma, SchoolType } from '../generated/prisma/client.js';
import { NOT_ENDED } from '../reference/in-force.js';
import { currentFirstYear, labelOfYear, membershipFirstYear } from '../reference/school-years.js';
import { typesListedAs } from '../reference/schools.js';
import { representativesOf } from '../management/elections.js';
import { readSettings, type RoleEmails } from '../settings/settings.js';
import { shownDates, whereWhen } from './events.js';
import type { CalendarEvent } from './icalendar.js';
import { mediaIdsOf } from './media-uses.js';
import { inTreeOrder } from './pages.js';
import { whereStatus } from './publication.js';
import type { RichContent } from './rich-content.js';

/**
 * What the public sees, decided here for every public route: published contents whose date has
 * come, public events, active schools, and names only with their mandate's consent. Whatever
 * else exists answers as if it did not.
 */

const NEXT_EVENTS = 3;
const LATEST_NEWS = 3;

const notFound = (what: string) => new ApiError(404, 'not_found', `${what} not found`);
const richOf = (value: Prisma.JsonValue | null) => value as unknown as RichContent | null;

// ---------------------------------------------------------------------------------------------
// Files, described for a page.
// ---------------------------------------------------------------------------------------------

const FILE_FIELDS = {
  id: true,
  kind: true,
  fileName: true,
  contentType: true,
  size: true,
  width: true,
  height: true,
  altText: true,
  transcript: true,
  caption: true,
  credit: true,
  versions: { select: { width: true, height: true }, orderBy: { width: 'asc' } },
} as const satisfies Prisma.MediaSelect;

type FileRecord = Prisma.MediaGetPayload<{ select: typeof FILE_FIELDS }>;

export type PublicFile = Omit<FileRecord, 'fileName'> & { fileName: string | null };
export type PublicFiles = Record<string, PublicFile>;

/** The files of the library a content shows, by identifier. */
export async function filesOf(
  db: Database,
  contents: (RichContent | null)[],
  images: (string | null)[],
): Promise<PublicFiles> {
  const ids = [
    ...images.filter((id): id is string => Boolean(id)),
    ...contents.flatMap((content) => (content ? mediaIdsOf(content) : [])),
  ];
  if (ids.length === 0) return {};
  const found = await db.media.findMany({ where: { id: { in: [...new Set(ids)] } }, select: FILE_FIELDS });
  return Object.fromEntries(
    found.map((file) => [
      file.id,
      // Documents and recordings are offered under their name; an image's name may say who is in it.
      { ...file, fileName: file.kind === 'IMAGE' ? null : file.fileName },
    ]),
  );
}

// ---------------------------------------------------------------------------------------------
// Pages.
// ---------------------------------------------------------------------------------------------

export interface PublicPageLink {
  id: string;
  title: string;
  path: string;
  depth: number;
}

/** The published pages, whose ancestors are all published too, in the order of the tree. */
export async function pageTree(db: Database, now = new Date()): Promise<PublicPageLink[]> {
  const pages = await db.page.findMany({
    select: { id: true, parentId: true, slug: true, title: true, position: true, state: true, publishedAt: true },
  });
  const published = new Set(
    (await db.page.findMany({ where: whereStatus('PUBLISHED', now), select: { id: true } })).map(({ id }) => id),
  );
  const ordered = inTreeOrder(pages);
  const visible = new Map<string, string>();
  for (const page of ordered) {
    // A parent comes before its children: a child of a hidden page is not in the map.
    const parentPath = page.parentId === null ? '' : visible.get(page.parentId);
    if (parentPath === undefined || !published.has(page.id)) continue;
    visible.set(page.id, `${parentPath}/${page.slug}`);
  }
  return ordered
    .filter(({ id }) => visible.has(id))
    .map(({ id, title, depth }) => ({ id, title, path: visible.get(id) ?? '', depth }));
}

/** One page by its full address, with its breadcrumb and its published children. */
export async function pageAt(db: Database, path: string, now = new Date()) {
  const slugs = path.split('/').filter(Boolean);
  const breadcrumb: { title: string; path: string }[] = [];
  let parentId: string | null = null;
  let page: Page | null = null;
  for (const slug of slugs) {
    page = await db.page.findFirst({ where: { slug, parentId, ...whereStatus('PUBLISHED', now) } });
    if (!page) throw notFound('Page');
    breadcrumb.push({ title: page.title, path: `${breadcrumb.at(-1)?.path ?? ''}/${slug}` });
    parentId = page.id;
  }
  if (!page) throw notFound('Page');
  const children = await db.page.findMany({
    where: { parentId: page.id, ...whereStatus('PUBLISHED', now) },
    orderBy: { position: 'asc' },
    select: { title: true, slug: true, lead: true },
  });
  const body = richOf(page.body) as RichContent;
  const pagePath = breadcrumb.at(-1)?.path ?? '';
  return {
    id: page.id,
    title: page.title,
    path: pagePath,
    lead: page.lead,
    body,
    seoDescription: page.seoDescription,
    shareImageId: page.shareImageId,
    publishedAt: page.publishedAt,
    updatedAt: page.updatedAt,
    breadcrumb: breadcrumb.slice(0, -1),
    children: children.map(({ title, slug, lead }) => ({ title, lead, path: `${pagePath}/${slug}` })),
    files: await filesOf(db, [body], [page.shareImageId]),
  };
}

// ---------------------------------------------------------------------------------------------
// News.
// ---------------------------------------------------------------------------------------------

const NEWS_SUMMARY = {
  id: true,
  title: true,
  slug: true,
  lead: true,
  coverImageId: true,
  publishedAt: true,
  actions: { select: { name: true, slug: true }, orderBy: { position: 'asc' } },
  schools: { where: { active: true }, select: { shortName: true, slug: true }, orderBy: { shortName: 'asc' } },
} as const satisfies Prisma.NewsSelect;

type NewsSummary = Prisma.NewsGetPayload<{ select: typeof NEWS_SUMMARY }>;

// The categories of a news item are only those the public sees.
const publishedNews = (now: Date): Prisma.NewsWhereInput => whereStatus('PUBLISHED', now);
const publicLinks = (news: NewsSummary, publishedActions: Set<string>) => ({
  ...news,
  actions: news.actions.filter(({ slug }) => publishedActions.has(slug)),
});

async function publishedActionSlugs(db: Database, now: Date): Promise<Set<string>> {
  const actions = await db.contentAction.findMany({ where: whereStatus('PUBLISHED', now), select: { slug: true } });
  return new Set(actions.map(({ slug }) => slug));
}

async function newsSummaries(db: Database, where: Prisma.NewsWhereInput, skip: number, take: number, now: Date) {
  const [items, total, actions] = await Promise.all([
    db.news.findMany({ where, select: NEWS_SUMMARY, orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }], skip, take }),
    db.news.count({ where }),
    publishedActionSlugs(db, now),
  ]);
  return {
    items: items.map((news) => publicLinks(news, actions)),
    total,
    files: await filesOf(db, [], items.map(({ coverImageId }) => coverImageId)),
  };
}

export interface NewsFilters {
  action?: string | undefined;
  school?: string | undefined;
}

const whereNews = ({ action, school }: NewsFilters, now: Date): Prisma.NewsWhereInput => ({
  ...publishedNews(now),
  ...(action && { actions: { some: { slug: action, ...whereStatus('PUBLISHED', now) } } }),
  ...(school && { schools: { some: { slug: school, active: true } } }),
});

export function newsList(db: Database, filters: NewsFilters, skip: number, take: number, now = new Date()) {
  return newsSummaries(db, whereNews(filters, now), skip, take, now);
}

export async function newsItem(db: Database, slug: string, now = new Date()) {
  const news = await db.news.findFirst({
    where: { slug, ...publishedNews(now) },
    select: { ...NEWS_SUMMARY, body: true },
  });
  if (!news) throw notFound('News');
  const body = richOf(news.body) as RichContent;
  return {
    ...publicLinks(news, await publishedActionSlugs(db, now)),
    body,
    files: await filesOf(db, [body], [news.coverImageId]),
  };
}

// ---------------------------------------------------------------------------------------------
// Events.
// ---------------------------------------------------------------------------------------------

const EVENT_SUMMARY = {
  id: true,
  title: true,
  slug: true,
  allDay: true,
  startsAt: true,
  endsAt: true,
  type: true,
  statusNote: true,
  imageId: true,
  place: { select: { name: true, postalAddress: true } },
  action: { select: { name: true, slug: true, state: true, publishedAt: true } },
} as const satisfies Prisma.EventSelect;

type EventSummary = Prisma.EventGetPayload<{ select: typeof EVENT_SUMMARY }>;

/** Published and public: an internal event is never shown, nor told to exist. */
const publicEvents = (now: Date): Prisma.EventWhereInput => ({
  ...whereStatus('PUBLISHED', now),
  visibility: 'PUBLIC',
});

function presentEvent({ action, ...event }: EventSummary, now: Date) {
  const actionShown = action && action.state === 'PUBLISHED' && action.publishedAt && action.publishedAt <= now;
  return {
    ...event,
    ...shownDates(event),
    action: actionShown ? { name: action.name, slug: action.slug } : null,
  };
}

export interface EventFilters {
  when: 'upcoming' | 'past';
  action?: string | undefined;
}

export async function eventList(
  db: Database,
  { when, action }: EventFilters,
  skip: number,
  take: number,
  now = new Date(),
) {
  const where: Prisma.EventWhereInput = {
    AND: [
      publicEvents(now),
      whereWhen(when, now),
      ...(action ? [{ action: { slug: action, ...whereStatus('PUBLISHED', now) } }] : []),
    ],
  };
  const order = when === 'upcoming' ? 'asc' : 'desc';
  const [items, total] = await Promise.all([
    db.event.findMany({ where, select: EVENT_SUMMARY, orderBy: [{ startsAt: order }, { id: 'asc' }], skip, take }),
    db.event.count({ where }),
  ]);
  return {
    items: items.map((event) => presentEvent(event, now)),
    total,
    files: await filesOf(db, [], items.map(({ imageId }) => imageId)),
  };
}

export async function eventItem(db: Database, slug: string, now = new Date()) {
  const event = await db.event.findFirst({
    where: { slug, ...publicEvents(now) },
    select: { ...EVENT_SUMMARY, body: true, externalUrl: true },
  });
  if (!event) throw notFound('Event');
  const { body, externalUrl, ...summary } = event;
  const content = richOf(body) as RichContent;
  return {
    ...presentEvent(summary, now),
    body: content,
    externalUrl,
    files: await filesOf(db, [content], [event.imageId]),
  };
}

/** The most a feed holds: years of an association's agenda. */
const MAX_FEED_EVENTS = 500;

const CALENDAR_EVENT = {
  id: true,
  title: true,
  slug: true,
  allDay: true,
  startsAt: true,
  endsAt: true,
  statusNote: true,
  updatedAt: true,
  place: { select: { name: true, postalAddress: true } },
} as const satisfies Prisma.EventSelect;

/** The public events not over yet, soonest first, for calendar applications. */
export function agendaFeed(db: Database, now = new Date()): Promise<CalendarEvent[]> {
  return db.event.findMany({
    where: { AND: [publicEvents(now), whereWhen('upcoming', now)] },
    select: CALENDAR_EVENT,
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take: MAX_FEED_EVENTS,
  });
}

/** One public event, past ones included, to add to a calendar. */
export async function calendarEvent(db: Database, slug: string, now = new Date()): Promise<CalendarEvent> {
  const event = await db.event.findFirst({ where: { slug, ...publicEvents(now) }, select: CALENDAR_EVENT });
  if (!event) throw notFound('Event');
  return event;
}

// ---------------------------------------------------------------------------------------------
// Actions.
// ---------------------------------------------------------------------------------------------

const ACTION_SUMMARY = { id: true, name: true, slug: true, summary: true, imageId: true } as const;

export async function actionList(db: Database, now = new Date()) {
  const items = await db.contentAction.findMany({
    where: whereStatus('PUBLISHED', now),
    select: ACTION_SUMMARY,
    orderBy: { position: 'asc' },
  });
  return { items, files: await filesOf(db, [], items.map(({ imageId }) => imageId)) };
}

/** An action with its next public events and its latest news. Its contact addresses stay private. */
export async function actionItem(db: Database, slug: string, now = new Date()) {
  const action = await db.contentAction.findFirst({
    where: { slug, ...whereStatus('PUBLISHED', now) },
    select: { ...ACTION_SUMMARY, body: true, keyFigures: true },
  });
  if (!action) throw notFound('Action');
  const body = richOf(action.body) as RichContent;
  const [events, news] = await Promise.all([
    eventList(db, { when: 'upcoming', action: slug }, 0, NEXT_EVENTS, now),
    newsList(db, { action: slug }, 0, LATEST_NEWS, now),
  ]);
  return {
    ...action,
    body,
    keyFigures: action.keyFigures as unknown as { value: string; label: string; subLabel?: string | null }[],
    nextEvents: events.items,
    latestNews: news.items,
    files: {
      ...events.files,
      ...news.files,
      ...(await filesOf(db, [body], [action.imageId])),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Schools.
// ---------------------------------------------------------------------------------------------

const SCHOOL_SUMMARY = {
  id: true,
  shortName: true,
  fullName: true,
  slug: true,
  type: true,
  town: true,
  photoId: true,
} as const satisfies Prisma.SchoolSelect;

export async function schoolList(db: Database, type?: SchoolType) {
  const items = await db.school.findMany({
    where: { active: true, ...(type && { type: { in: typesListedAs(type) } }) },
    select: SCHOOL_SUMMARY,
    orderBy: [{ type: 'asc' }, { shortName: 'asc' }],
  });
  return { items, files: await filesOf(db, [], items.map(({ photoId }) => photoId)) };
}

/** A school with its details, its representatives as its list chose, and its latest news. */
export async function schoolItem(db: Database, slug: string, now = new Date()) {
  const school = await db.school.findFirst({
    where: { slug, active: true },
    select: {
      ...SCHOOL_SUMMARY,
      postalAddress: true,
      phone: true,
      email: true,
      website: true,
      headName: true,
      hours: true,
      size: true,
      information: true,
      attachedTo: { select: { shortName: true, slug: true, active: true } },
      attached: { where: { active: true }, select: { shortName: true, slug: true }, orderBy: { shortName: 'asc' } },
    },
  });
  if (!school) throw notFound('School');
  const information = richOf(school.information);
  const news = await newsList(db, { school: slug }, 0, LATEST_NEWS, now);
  const { attachedTo, ...fields } = school;
  return {
    ...fields,
    information,
    attachedTo: attachedTo?.active ? { shortName: attachedTo.shortName, slug: attachedTo.slug } : null,
    representatives: await representativesOf(db, school.id, now),
    latestNews: news.items,
    files: { ...news.files, ...(await filesOf(db, [information], [school.photoId])) },
  };
}

// ---------------------------------------------------------------------------------------------
// Team and membership.
// ---------------------------------------------------------------------------------------------

/**
 * The mandates in force this year: a name and a face only with its consent, the address of the
 * function always, the one set in the settings when the mandate has none.
 */
export async function team(db: Database, now = new Date()) {
  const firstYear = currentFirstYear(now);
  const { roleEmails } = await readSettings(db);
  const mandates = await db.mandate.findMany({
    where: { ...NOT_ENDED, schoolYear: { firstYear } },
    orderBy: [{ body: 'asc' }, { position: 'asc' }],
    select: {
      id: true,
      function: true,
      body: true,
      functionEmail: true,
      displayConsentAt: true,
      photoId: true,
      guardian: { select: { firstName: true, lastName: true } },
      school: { select: { shortName: true, slug: true, active: true } },
    },
  });
  const members = mandates.map(({ displayConsentAt, guardian, school, photoId, functionEmail, ...mandate }) => {
    const isShown = displayConsentAt !== null && guardian !== null;
    return {
      ...mandate,
      functionEmail: functionEmail ?? roleEmails[mandate.function as keyof RoleEmails] ?? null,
      name: isShown ? `${guardian.firstName} ${guardian.lastName}` : null,
      photoId: isShown ? photoId : null,
      school: school?.active ? { shortName: school.shortName, slug: school.slug } : null,
    };
  });
  return {
    schoolYear: labelOfYear(firstYear),
    bureau: members.filter(({ body }) => body === 'BUREAU'),
    board: members.filter(({ body }) => body === 'BOARD'),
    files: await filesOf(db, [], members.map(({ photoId }) => photoId)),
  };
}

/** What the whole site shows of the settings: never an address, which the contact form replaces. */
export async function publicSettings(db: Database) {
  const { contactEmail: _general, roleEmails: _roles, ...shown } = await readSettings(db);
  return shown;
}

/** The year a family joins today, its fee and its HelloAsso form, when they are decided. */
export async function membership(db: Database, now = new Date()) {
  const firstYear = membershipFirstYear(now);
  const year = await db.schoolYear.findUnique({
    where: { firstYear },
    select: { feeCents: true, helloAssoFormSlug: true },
  });
  return {
    schoolYear: labelOfYear(firstYear),
    firstYear,
    feeCents: year?.feeCents ?? null,
    helloAssoFormSlug: year?.helloAssoFormSlug ?? null,
  };
}

// ---------------------------------------------------------------------------------------------
// Sitemap.
// ---------------------------------------------------------------------------------------------

export interface SitemapEntry {
  path: string;
  updatedAt: Date;
}

/** Every content the public sees at an address of its own, with its last change. */
export async function sitemapEntries(db: Database, now = new Date()): Promise<SitemapEntry[]> {
  const bySlug = { slug: true, updatedAt: true } as const;
  const [tree, pages, actions, schools, news, events] = await Promise.all([
    pageTree(db, now),
    db.page.findMany({ where: whereStatus('PUBLISHED', now), select: { id: true, updatedAt: true } }),
    db.contentAction.findMany({ where: whereStatus('PUBLISHED', now), select: bySlug, orderBy: { position: 'asc' } }),
    db.school.findMany({ where: { active: true }, select: bySlug, orderBy: { slug: 'asc' } }),
    db.news.findMany({ where: publishedNews(now), select: bySlug, orderBy: { publishedAt: 'desc' } }),
    db.event.findMany({ where: publicEvents(now), select: bySlug, orderBy: { startsAt: 'desc' } }),
  ]);
  const pageChanges = new Map(pages.map(({ id, updatedAt }) => [id, updatedAt]));
  const under = (prefix: string, items: { slug: string; updatedAt: Date }[]) =>
    items.map(({ slug, updatedAt }) => ({ path: `${prefix}/${slug}`, updatedAt }));
  return [
    ...tree.flatMap(({ id, path }) => {
      const updatedAt = pageChanges.get(id);
      return updatedAt ? [{ path, updatedAt }] : [];
    }),
    ...under('/actions', actions),
    ...under('/etablissements', schools),
    ...under('/actualites', news),
    ...under('/agenda', events),
  ];
}

// ---------------------------------------------------------------------------------------------
// Redirects.
// ---------------------------------------------------------------------------------------------

/** Every former address and where it leads: what the frontend answers before any page. */
export function redirectList(db: Database) {
  return db.redirect.findMany({
    select: { source: true, target: true, permanent: true },
    orderBy: { source: 'asc' },
  });
}
