import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { writeAccounts } from '../accounts/accounts.js';
import { writeWithAudit, type AuditEntry, type AuditRecorder } from '../audit/audit.js';
import { loadConfig, type AppConfig } from '../config.js';
import type { Database } from '../db.js';
import type {
  CareersForumStatus,
  GoverningBody,
  GuardianRank,
  MandateFunction,
  MembershipOrigin,
  MembershipStatus,
  PaymentMeans,
  Prisma,
  Role,
  SchoolLevel,
  SchoolType,
} from '../generated/prisma/client.js';
import { createAction, publishAction, type NewAction } from '../content/actions.js';
import { createEvent, parisDay, parisMidnight, publishEvent, type NewEvent } from '../content/events.js';
import { markdownToRichContent } from '../content/markdown.js';
import { LEGAL_PAGES } from './legal-pages.js';
import { cleanFile, storeFile, updateTexts } from '../content/media.js';
import { createNews, publishNews } from '../content/news.js';
import { createPage, publishPage, type NewPage } from '../content/pages.js';
import { createPlace } from '../content/places.js';
import { createRedirects, sourceOf } from '../content/redirects.js';
import { writeMandates } from '../reference/guardians.js';
import { updateMandate } from '../reference/mandates.js';
import { currentFirstYear, membershipFirstYear } from '../reference/school-years.js';
import { updateSettings } from '../settings/settings.js';
import { runSeed } from './run.js';

const SYSTEM = { type: 'SYSTEM' } as const;

// Fixed identifiers: running again finds what is already there.
const BUREAU_PERSON = 'demo-charlie';
const HEAD_OF_LIST_PERSON = 'demo-tete-de-liste';

// example.org belongs to nobody: an e-mail sent there by mistake reaches no one.
const DEMO_ACCOUNTS: {
  email: string;
  name: string;
  role: Role;
  disabled?: true;
  guardianId?: string;
}[] = [
  { email: 'admin@example.org', name: 'Camille Démo', role: 'ADMIN' },
  { email: 'editeur@example.org', name: 'Sacha Démo', role: 'EDITOR' },
  { email: 'lecteur@example.org', name: 'Alix Démo', role: 'READER' },
  // Its only right comes from a mandate.
  {
    email: 'bureau@example.org',
    name: 'Charlie Démo',
    role: 'READER',
    guardianId: BUREAU_PERSON,
  },
  { email: 'desactive@example.org', name: 'Lou Démo', role: 'EDITOR', disabled: true },
  // Its only right comes from heading the list of a school this year.
  { email: 'tete-de-liste@example.org', name: 'Morgan Démo', role: 'READER', guardianId: HEAD_OF_LIST_PERSON },
];

const FEE_CENTS = 1000;

const PLAISANCE = 'Plaisance du Touch';

// Names only, which are public. Contact details are left to the takeover of the real data.
const DEMO_SCHOOLS: [slug: string, shortName: string, type: SchoolType, town: string][] = [
  ['le-ble-en-herbe', 'Le Blé en Herbe', 'NURSERY', PLAISANCE],
  ['pauline-kergomard', 'Pauline Kergomard', 'NURSERY', PLAISANCE],
  ['trois-pommes', 'Trois Pommes', 'NURSERY', PLAISANCE],
  ['alphonse-daudet', 'Alphonse Daudet', 'ELEMENTARY', PLAISANCE],
  ['jacques-prevert', 'Jacques Prévert', 'ELEMENTARY', PLAISANCE],
  ['la-riviere', 'La Rivière', 'PRIMARY', PLAISANCE],
  ['marcel-pagnol', 'Marcel Pagnol', 'PRIMARY', PLAISANCE],
  ['galilee', 'Galilée', 'MIDDLE', 'La Salvetat-Saint-Gilles'],
  ['jules-verne', 'Jules Verne', 'MIDDLE', PLAISANCE],
  ['dissard-francoise', 'Dissard-Françoise', 'HIGH', 'Tournefeuille'],
];

const FULL_NAME_START: Record<SchoolType, string> = {
  NURSERY: 'École maternelle',
  ELEMENTARY: 'École élémentaire',
  PRIMARY: 'École primaire',
  MIDDLE: 'Collège',
  HIGH: 'Lycée Polyvalent Marie-Louise',
};

/** Invented people, with the function they hold each year. */
const DEMO_TEAM: {
  id: string;
  firstName: string;
  function: MandateFunction;
  body: GoverningBody;
  hasAgreed: boolean;
}[] = [
  {
    id: 'demo-dominique',
    firstName: 'Dominique',
    function: 'PRESIDENT',
    body: 'BUREAU',
    hasAgreed: true,
  },
  {
    id: 'demo-maxime',
    firstName: 'Maxime',
    function: 'TREASURER',
    body: 'BUREAU',
    hasAgreed: true,
  },
  {
    id: BUREAU_PERSON,
    firstName: 'Charlie',
    function: 'SECRETARY',
    body: 'BUREAU',
    hasAgreed: false,
  },
  {
    id: 'demo-noa',
    firstName: 'Noa',
    function: 'COMMUNICATION',
    body: 'BOARD',
    hasAgreed: true,
  },
  {
    id: 'demo-eden',
    firstName: 'Eden',
    function: 'BOARD_MEMBER',
    body: 'BOARD',
    hasAgreed: false,
  },
];

function refuseUnlessAsked(config: AppConfig): void {
  if (!config.DEMO_DATA) throw new Error('Demonstration data requires DEMO_DATA=true');
}

async function recordCreations(
  audit: AuditRecorder,
  objectType: AuditEntry['objectType'],
  summary: string,
  created: { id: string }[],
): Promise<number> {
  for (const { id } of created) {
    await audit.record({ action: 'CREATE', objectType, objectId: id, summary });
  }
  return created.length;
}

/** Plain images, a one-page PDF and three notes: enough to try the library without anyone's photo. */
const DEMO_FILES: {
  id: string;
  fileName: string;
  make: () => Promise<Buffer>;
  altText?: string;
  transcript?: string;
  caption?: string;
}[] = [
  {
    id: 'demo-media-cour',
    fileName: 'cour-de-recreation.jpg',
    make: () => plainImage(1800, 1200, '#1f5aa0', 'jpeg'),
    altText: 'Une cour d’école vide, sous un ciel bleu',
    caption: 'Image de démonstration',
  },
  {
    id: 'demo-media-bourse',
    fileName: 'bourse-aux-vetements.jpg',
    make: () => plainImage(1600, 900, '#e5a12b', 'jpeg'),
    altText: 'Des portants de vêtements alignés dans une salle',
  },
  {
    id: 'demo-media-affiche',
    fileName: 'affiche-forum.png',
    make: () => plainImage(800, 1100, '#3f8f5a', 'png'),
  },
  { id: 'demo-media-programme', fileName: 'programme-forum.pdf', make: async () => demoPdf() },
  {
    id: 'demo-media-son',
    fileName: 'carillon.wav',
    make: async () => demoSound(),
    transcript: 'Trois notes de carillon, de la plus grave à la plus aiguë. Personne ne parle.',
  },
  // Plain squares in place of faces: no real person's photo in the demonstration.
  {
    id: 'demo-media-portrait-1',
    fileName: 'portrait-1.jpg',
    make: () => plainImage(600, 600, '#7a4f9a', 'jpeg'),
    altText: 'Portrait de démonstration',
  },
  {
    id: 'demo-media-portrait-2',
    fileName: 'portrait-2.jpg',
    make: () => plainImage(600, 600, '#b0532f', 'jpeg'),
    altText: 'Portrait de démonstration',
  },
];

/** Photos of the mandates of the year: the first two agreed to be shown, the third did not. */
const DEMO_PHOTOS: [person: string, mediaId: string][] = [
  ['demo-dominique', 'demo-media-portrait-1'],
  ['demo-maxime', 'demo-media-portrait-2'],
  [BUREAU_PERSON, 'demo-media-portrait-1'],
];

const DEMO_SETTINGS = {
  contactEmail: 'contact@example.org',
  roleEmails: { PRESIDENT: 'presidence@example.org', TREASURER: 'tresorerie@example.org', SECRETARY: 'secretariat@example.org' },
  keyFigures: [
    { value: '1987', label: 'année de création' },
    { value: '650', label: 'familles adhérentes', subLabel: 'chiffre de démonstration' },
    { value: '12', label: 'établissements' },
    { value: '80', label: 'bénévoles' },
  ],
  facebookUrl: 'https://www.facebook.com/exemple',
  instagramUrl: 'https://www.instagram.com/exemple',
  linkedinUrl: null,
  helloAssoOrganization: 'exemple',
};

/** Invented messages, one already handled. */
const DEMO_MESSAGES: (Omit<Prisma.ContactMessageCreateManyInput, 'receivedAt'> & { daysAgo: number })[] = [
  {
    id: 'demo-message-1',
    name: 'Alex Exemple',
    email: 'alex@example.org',
    topic: 'MEMBERSHIP',
    subject: 'L’adhésion',
    message: 'Bonjour,\n\npeut-on adhérer en cours d’année ?\n\nMerci.',
    daysAgo: 1,
  },
  {
    id: 'demo-message-2',
    name: 'Robin Exemple',
    email: 'robin@example.org',
    topic: 'OTHER',
    subject: 'Autre sujet',
    message: 'Bonjour, où trouver le compte rendu du dernier conseil d’école ?',
    daysAgo: 3,
  },
  {
    id: 'demo-message-3',
    name: 'Sam Exemple',
    email: 'sam@example.org',
    topic: 'ASSOCIATION',
    subject: 'L’association',
    message: 'Merci pour la bourse aux vêtements !',
    daysAgo: 10,
    state: 'HANDLED',
  },
];

function plainImage(width: number, height: number, colour: string, format: 'jpeg' | 'png') {
  const image = sharp({ create: { width, height, channels: 3, background: colour } });
  return (format === 'jpeg' ? image.jpeg() : image.png()).toBuffer();
}

/** Three notes, one after the other: enough to try the player without anyone's voice. */
function demoSound(): Buffer {
  const rate = 8000;
  const notes = [523.25, 659.25, 783.99];
  const noteLength = rate;
  const samples = Buffer.alloc(notes.length * noteLength * 2);
  notes.forEach((frequency, note) => {
    for (let at = 0; at < noteLength; at += 1) {
      const loudness = 8000 * Math.exp((-4 * at) / noteLength);
      const sample = loudness * Math.sin((2 * Math.PI * frequency * at) / rate);
      samples.writeInt16LE(Math.round(sample), (note * noteLength + at) * 2);
    }
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  // Whole samples, one channel, 16 bits each.
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

/** One empty A4 page. */
function demoPdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** The actions of the current site, with invented texts. Their files come from `DEMO_FILES`. */
const DEMO_ACTIONS: (NewAction & { publish: boolean })[] = [
  {
    name: 'Représentation des parents',
    slug: 'representation-des-parents',
    summary: 'Des parents élus portent la voix des familles aux conseils d’école et d’administration.',
    publish: true,
  },
  {
    name: 'Actions éco-citoyennes',
    slug: 'actions-eco-citoyennes',
    summary: 'Collectes, ateliers et petits gestes pour des écoles plus sobres.',
    publish: true,
  },
  {
    name: 'Bourse aux vêtements',
    slug: 'bourse-aux-vetements',
    summary: 'Deux fois par an, des vêtements d’enfants à petits prix, vendus par des familles.',
    imageId: 'demo-media-bourse',
    keyFigures: [
      { value: '2', label: 'éditions par an' },
      { value: '30', label: 'bénévoles', subLabel: 'texte de démonstration' },
    ],
    contactEmails: ['bourse@example.org'],
    publish: true,
  },
  {
    name: 'Forum des métiers et des formations',
    slug: 'forum-des-metiers',
    summary: 'Des professionnels présentent leur métier aux collégiens.',
    // Its poster has no alt text yet: it stays a draft, to show the rule.
    imageId: 'demo-media-affiche',
    publish: false,
  },
  {
    name: 'Commission cantine',
    slug: 'commission-cantine',
    summary: 'Des parents suivent les menus et la qualité des repas avec la commune.',
    publish: true,
  },
];

/** A small tree of background pages. Parents come before their children. */
const DEMO_PAGES: (Omit<NewPage, 'body' | 'parentId'> & {
  body: string;
  /** Played after the text: Markdown has no recording. */
  recording?: { mediaId: string; title: string };
  parentSlug?: string;
})[] = [
  {
    title: 'L’association',
    slug: 'association',
    body: [
      '## Qui sommes-nous',
      'Texte de démonstration.',
      '![Une cour](/api/media/demo-media-cour/960)',
    ].join('\n\n'),
  },
  {
    title: 'Informations pratiques',
    slug: 'informations-pratiques',
    parentSlug: 'association',
    body: '## Nous écrire\n\nTexte de démonstration, avec un [lien](https://example.org).',
  },
  {
    title: 'Statuts',
    slug: 'statuts',
    parentSlug: 'association',
    body: 'Texte de démonstration.\n\n[Le programme du forum](/api/media/demo-media-programme/file)',
    recording: { mediaId: 'demo-media-son', title: 'Le carillon de démonstration' },
  },
  // The drafts of lot 7, to be completed with the association's details before the go-live.
  { title: 'Mentions légales', slug: 'mentions-legales', body: LEGAL_PAGES['mentions-legales']! },
  { title: 'Politique de confidentialité', slug: 'politique-de-confidentialite', body: LEGAL_PAGES['politique-de-confidentialite']! },
  { title: 'Accessibilité', slug: 'accessibilite', body: LEGAL_PAGES['accessibilite']! },
];

const DEMO_PLACES = [
  { name: 'Espace Monestié', postalAddress: 'Plaisance du Touch' },
  { name: 'Gymnase du collège', postalAddress: 'Plaisance du Touch' },
  { name: 'Salle de réunion de la mairie', postalAddress: 'Plaisance du Touch' },
];

/** Published some days ago, over two school years, with the actions and schools they concern. */
const DEMO_NEWS: {
  title: string;
  slug: string;
  daysAgo: number;
  lead?: string;
  coverImageId?: string;
  actions?: string[];
  schools?: string[];
}[] = [
  {
    title: 'Une belle bourse d’automne',
    slug: 'bourse-automne',
    daysAgo: 20,
    lead: 'Texte de démonstration.',
    coverImageId: 'demo-media-bourse',
    actions: ['bourse-aux-vetements'],
  },
  {
    title: 'Les résultats des élections de parents',
    slug: 'resultats-elections',
    daysAgo: 60,
    actions: ['representation-des-parents'],
    schools: ['alphonse-daudet', 'jacques-prevert', 'jules-verne'],
  },
  { title: 'C’est la rentrée', slug: 'rentree', daysAgo: 100, coverImageId: 'demo-media-cour' },
  {
    title: 'Le compte rendu de la commission cantine',
    slug: 'commission-cantine-printemps',
    daysAgo: 220,
    actions: ['commission-cantine'],
    schools: ['la-riviere', 'marcel-pagnol'],
  },
  {
    title: 'Le forum des métiers en images',
    slug: 'forum-en-images',
    daysAgo: 300,
    actions: ['forum-des-metiers'],
    schools: ['jules-verne'],
  },
  {
    title: 'Une collecte de fournitures réussie',
    slug: 'collecte-fournitures',
    daysAgo: 480,
    actions: ['actions-eco-citoyennes'],
  },
];

/** Some days from today, at an hour in Paris, or all day. */
const DEMO_EVENTS: (Omit<NewEvent, 'startsAt' | 'endsAt' | 'placeId' | 'actionId'> & {
  inDays: number;
  hours?: [start: number, end: number];
  days?: number;
  place?: string;
  action?: string;
})[] = [
  { title: 'Assemblée générale', slug: 'assemblee-generale', type: 'GENERAL_MEETING', inDays: -60, hours: [20, 22], place: 'Espace Monestié' },
  {
    title: 'Préparation des conseils d’école',
    slug: 'preparation-conseils',
    type: 'MEETING',
    inDays: -14,
    hours: [20, 22],
    visibility: 'INTERNAL',
    action: 'representation-des-parents',
  },
  {
    title: 'Réunion du bureau',
    slug: 'reunion-bureau',
    type: 'MEETING',
    inDays: 7,
    hours: [20, 22],
    visibility: 'INTERNAL',
    place: 'Salle de réunion de la mairie',
  },
  {
    title: 'Bourse aux vêtements de printemps',
    slug: 'bourse-printemps',
    type: 'CLOTHES_SALE',
    inDays: 20,
    days: 2,
    place: 'Espace Monestié',
    action: 'bourse-aux-vetements',
    imageId: 'demo-media-bourse',
    statusNote: 'Dépôts complets',
  },
  {
    title: 'Forum des métiers',
    slug: 'forum-des-metiers',
    type: 'CAREERS_FORUM',
    inDays: 45,
    hours: [9, 13],
    place: 'Gymnase du collège',
    action: 'forum-des-metiers',
    externalUrl: 'https://example.org/forum',
  },
];

const HOUR_MS = 3_600_000;

/** Adds the demonstration places, news and events that are missing, after actions and schools. */
async function seedDemoAgenda(db: Database, now: Date): Promise<number> {
  let count = 0;
  const places = await db.place.findMany();
  for (const place of DEMO_PLACES) {
    if (places.some(({ name }) => name === place.name)) continue;
    places.push(await createPlace(db, SYSTEM, place));
    count += 1;
  }
  const actions = await db.contentAction.findMany({ select: { id: true, slug: true } });
  const schools = await db.school.findMany({ select: { id: true, slug: true } });
  const idsOf = (rows: { id: string; slug: string }[], slugs: string[] = []) =>
    rows.filter(({ slug }) => slugs.includes(slug)).map(({ id }) => id);

  const news = await db.news.findMany({ select: { slug: true } });
  for (const { daysAgo, actions: actionSlugs, schools: schoolSlugs, ...input } of DEMO_NEWS) {
    if (news.some(({ slug }) => slug === input.slug)) continue;
    const created = await createNews(db, SYSTEM, {
      ...input,
      body: markdownToRichContent('Texte de démonstration.'),
      actionIds: idsOf(actions, actionSlugs),
      schoolIds: idsOf(schools, schoolSlugs),
    });
    await publishNews(db, SYSTEM, created.id, new Date(now.getTime() - daysAgo * 24 * HOUR_MS));
    count += 1;
  }

  const events = await db.event.findMany({ select: { slug: true } });
  for (const { inDays, hours, days, place, action, ...input } of DEMO_EVENTS) {
    if (events.some(({ slug }) => slug === input.slug)) continue;
    const first = parisDay(new Date(now.getTime() + inDays * 24 * HOUR_MS));
    const midnight = parisMidnight(first).getTime();
    const dates = hours
      ? {
          startsAt: new Date(midnight + hours[0] * HOUR_MS).toISOString(),
          endsAt: new Date(midnight + hours[1] * HOUR_MS).toISOString(),
        }
      : {
          allDay: true,
          startsAt: first,
          endsAt: parisDay(new Date(midnight + ((days ?? 1) - 1) * 24 * HOUR_MS + 12 * HOUR_MS)),
        };
    const created = await createEvent(
      db,
      SYSTEM,
      {
        ...input,
        ...dates,
        body: markdownToRichContent('Texte de démonstration.'),
        placeId: places.find(({ name }) => name === place)?.id ?? null,
        actionId: actions.find(({ slug }) => slug === action)?.id ?? null,
      },
      { publicOnly: false },
    );
    await publishEvent(db, SYSTEM, created.id, { publicOnly: false });
    count += 1;
  }
  return count;
}

// Former addresses of the WordPress site, as the migration of lot 6 writes them.
const DEMO_REDIRECTS = [
  { source: '/lassociation/lequipe-alpe/', target: '/association/equipe' },
  { source: '/contactez-nous/', target: '/contact' },
  { source: '/adherer/', target: '/adhesion', permanent: false },
];

/** Adds the demonstration contents that are missing, after the files they show and the schools. */
export async function seedDemoContent(
  db: Database,
  config: AppConfig,
  now = new Date(),
): Promise<number> {
  refuseUnlessAsked(config);
  let count = 0;
  const actions = await db.contentAction.findMany({ select: { slug: true } });
  for (const { publish, ...input } of DEMO_ACTIONS) {
    if (actions.some(({ slug }) => slug === input.slug)) continue;
    const action = await createAction(db, SYSTEM, input);
    if (publish) await publishAction(db, SYSTEM, action.id);
    count += 1;
  }
  for (const { parentSlug, body, recording, ...input } of DEMO_PAGES) {
    const parent = parentSlug
      ? await db.page.findFirst({ where: { slug: parentSlug, parentId: null } })
      : null;
    const parentId = parent?.id ?? null;
    if (await db.page.findFirst({ where: { slug: input.slug, parentId } })) continue;
    const content = markdownToRichContent(body);
    if (recording) content.content.push({ type: 'audio', attrs: recording });
    const page = await createPage(db, SYSTEM, { ...input, parentId, body: content });
    await publishPage(db, SYSTEM, page.id);
    count += 1;
  }
  const redirects = new Set((await db.redirect.findMany({ select: { source: true } })).map(({ source }) => source));
  const missing = DEMO_REDIRECTS.filter(({ source }) => !redirects.has(sourceOf(source)));
  if (missing.length > 0) count += (await createRedirects(db, SYSTEM, missing)).length;
  return count + (await seedDemoAgenda(db, now));
}

/** Adds the demonstration files that are missing, and leaves the others as they are. */
export async function seedDemoMedia(db: Database, config: AppConfig): Promise<number> {
  refuseUnlessAsked(config);
  const existing = await db.media.findMany({
    where: { id: { in: DEMO_FILES.map(({ id }) => id) } },
    select: { id: true },
  });
  let count = 0;
  for (const { id, fileName, make, altText, transcript, caption } of DEMO_FILES) {
    if (existing.some((media) => media.id === id)) continue;
    await storeFile(db, SYSTEM, fileName, await cleanFile(await make()), id);
    if (altText || transcript || caption) {
      await updateTexts(db, SYSTEM, id, {
        altText: altText ?? null,
        transcript: transcript ?? null,
        caption: caption ?? null,
      });
    }
    count += 1;
  }
  return count;
}

/** Creates the demonstration accounts that are missing, and leaves the others as they are. */
export async function seedDemoAccounts(db: Database, config: AppConfig): Promise<number> {
  refuseUnlessAsked(config);
  const people = await db.guardian.findMany({
    where: { id: { in: [BUREAU_PERSON, HEAD_OF_LIST_PERSON] }, account: null },
    select: { id: true },
  });

  return writeAccounts(db, SYSTEM, async (tx, audit) => {
    const created = await tx.user.createManyAndReturn({
      data: DEMO_ACCOUNTS.map(({ disabled, guardianId, ...account }) => ({
        ...account,
        id: randomUUID(),
        emailVerified: true,
        origin: 'ADMINISTRATOR' as const,
        disabledAt: disabled ? new Date() : null,
        guardianId: people.some(({ id }) => id === guardianId) ? (guardianId ?? null) : null,
      })),
      skipDuplicates: true,
      select: { id: true },
    });
    if (created.length === 0) audit.nothingToRecord();
    return recordCreations(audit, 'ACCOUNT', 'Compte de démonstration créé', created);
  });
}

/**
 * Creates the demonstration years, schools, people and mandates that are missing. The years follow
 * today's date, so that there is always a team in office. Next year is left without one, to renew.
 */
export async function seedDemoReference(
  db: Database,
  config: AppConfig,
  now = new Date(),
): Promise<number> {
  refuseUnlessAsked(config);
  const current = currentFirstYear(now);

  return writeMandates(db, SYSTEM, async (tx, audit) => {
    const createMissing = { skipDuplicates: true, select: { id: true } } as const;
    let count = 0;
    count += await recordCreations(
      audit,
      'SCHOOL_YEAR',
      'Année scolaire de démonstration créée',
      await tx.schoolYear.createManyAndReturn({
        data: [current - 1, current, current + 1].map((firstYear) => ({
          firstYear,
          feeCents: firstYear > current ? null : FEE_CENTS,
        })),
        ...createMissing,
      }),
    );
    count += await recordCreations(
      audit,
      'SCHOOL',
      'Établissement de démonstration créé',
      await tx.school.createManyAndReturn({
        data: DEMO_SCHOOLS.map(([slug, shortName, type, town]) => ({
          slug,
          shortName,
          fullName: `${FULL_NAME_START[type]} ${shortName}`,
          type,
          town,
        })),
        ...createMissing,
      }),
    );
    count += await recordCreations(
      audit,
      'GUARDIAN',
      'Personne de démonstration créée',
      await tx.guardian.createManyAndReturn({
        data: DEMO_TEAM.map(({ id, firstName }) => ({ id, firstName, lastName: 'Démo' })),
        ...createMissing,
      }),
    );

    const years = await tx.schoolYear.findMany({
      where: { firstYear: { in: [current - 1, current] } },
    });
    const mandates: Prisma.MandateCreateManyInput[] = years.flatMap((year) =>
      DEMO_TEAM.map((member, index) => ({
        id: `${member.id}-${year.firstYear}`,
        schoolYearId: year.id,
        guardianId: member.id,
        function: member.function,
        body: member.body,
        displayConsentAt: member.hasAgreed ? now : null,
        position: index + 1,
      })),
    );
    count += await recordCreations(
      audit,
      'MANDATE',
      'Mandat de démonstration créé',
      await tx.mandate.createManyAndReturn({ data: mandates, ...createMissing }),
    );
    if (count === 0) audit.nothingToRecord();
    return count;
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

interface DemoParent {
  /** A person of the team already, or a new one. */
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  occupation?: string;
  careersForum?: CareersForumStatus;
}

interface DemoMembership {
  year: 0 | -1;
  status: MembershipStatus;
  paymentMeans: PaymentMeans;
  origin: MembershipOrigin;
  /** A cheque or cash already received. */
  isReceived?: boolean;
}

const ONLINE = { status: 'VALIDATED', paymentMeans: 'CARD', origin: 'HELLOASSO' } as const;

/** Invented families: phones in the 06 00 range nobody is given, addresses at example.org. */
const DEMO_FAMILIES: {
  id: string;
  name: string;
  notes?: string;
  parents: DemoParent[];
  children: { school?: string; otherSchool?: string; level?: SchoolLevel }[];
  /** By year: 0 is the year families join today, -1 the one before. */
  memberships: DemoMembership[];
}[] = [
  {
    id: 'demo-famille-demo',
    name: 'Démo',
    parents: [
      { id: 'demo-dominique' },
      { id: 'demo-alex', firstName: 'Alex', lastName: 'Démo', email: 'alex.demo@example.org', phone: '+33600000001', occupation: 'Infirmier', careersForum: 'TO_CONTACT' },
    ],
    children: [
      { school: 'alphonse-daudet', level: 'CE2' },
      { school: 'jules-verne', level: 'CINQUIEME' },
    ],
    memberships: [{ year: -1, ...ONLINE }, { year: 0, ...ONLINE }],
  },
  {
    id: 'demo-famille-bernard',
    name: 'Bernard',
    notes: 'Note interne de démonstration.',
    parents: [
      { id: 'demo-sam', firstName: 'Sam', lastName: 'Bernard', email: 'sam.bernard@example.org', phone: '+33600000002', occupation: 'Architecte', careersForum: 'SPEAKS' },
      { id: 'demo-lou', firstName: 'Lou', lastName: 'Bernard', phone: '+33600000003' },
    ],
    children: [{ school: 'la-riviere', level: 'GS' }],
    memberships: [
      { year: -1, status: 'VALIDATED', paymentMeans: 'CASH', origin: 'MANUAL', isReceived: true },
      { year: 0, status: 'PENDING', paymentMeans: 'CHEQUE', origin: 'MANUAL' },
    ],
  },
  {
    id: 'demo-famille-noa',
    name: 'Démo',
    parents: [{ id: 'demo-noa' }],
    children: [{ otherSchool: 'École Saint-Exupéry (Toulouse)', level: 'CM2' }],
    // A double.
    memberships: [{ year: 0, ...ONLINE }, { year: 0, ...ONLINE }],
  },
  {
    id: 'demo-famille-roux',
    name: 'Roux',
    parents: [{ id: 'demo-jo', firstName: 'Jo', lastName: 'Roux', email: 'jo.roux@example.org', phone: '+33600000004' }],
    children: [
      { school: 'trois-pommes', level: 'PS' },
      { school: 'marcel-pagnol', level: 'CM1' },
      { school: 'dissard-francoise', level: 'TERMINALE' },
    ],
    memberships: [{ year: -1, ...ONLINE }, { year: 0, ...ONLINE, status: 'REFUNDED' }],
  },
];

const RANKS: GuardianRank[] = ['FIRST', 'SECOND'];

/**
 * Families with their parents, children and memberships, where they do not exist yet. After the
 * reference.
 */
export async function seedDemoFamilies(db: Database, config: AppConfig, now = new Date()): Promise<number> {
  refuseUnlessAsked(config);
  const joining = membershipFirstYear(now);
  return writeMandates(db, SYSTEM, async (tx, audit) => {
    const schools = new Map((await tx.school.findMany({ select: { id: true, slug: true } })).map(({ id, slug }) => [slug, id]));
    const years = new Map(
      (await tx.schoolYear.findMany({ where: { firstYear: { in: [joining - 1, joining] } }, select: { id: true, firstYear: true, feeCents: true } }))
        .map((year) => [year.firstYear - joining, year]),
    );
    let count = 0;
    for (const family of DEMO_FAMILIES) {
      if (await tx.family.findUnique({ where: { id: family.id } })) continue;
      await tx.family.create({ data: { id: family.id, name: family.name, notes: family.notes ?? null } });
      for (const [index, { id, firstName, lastName, ...details }] of family.parents.entries()) {
        const place = { familyId: family.id, rank: RANKS[index] ?? 'FIRST' };
        if (firstName && lastName) {
          await tx.guardian.create({ data: { id, firstName, lastName, ...details, ...place } });
        } else {
          await tx.guardian.update({ where: { id }, data: place });
        }
      }
      await tx.child.createMany({
        data: family.children.map(({ school, otherSchool, level }, index) => ({
          familyId: family.id,
          rank: index + 1,
          schoolId: school ? (schools.get(school) ?? null) : null,
          otherSchool: otherSchool ?? null,
          level: level ?? null,
        })),
      });
      await audit.record({ action: 'CREATE', objectType: 'FAMILY', objectId: family.id, summary: 'Famille de démonstration créée' });
      count += 1;
    }
    // Apart from the families: they may come from before the memberships existed.
    const memberships = await tx.membership.createManyAndReturn({
      data: DEMO_FAMILIES.flatMap((family) =>
        family.memberships.flatMap(({ year, isReceived, ...membership }, index) => {
          const schoolYear = years.get(year);
          if (!schoolYear) return [];
          const joinedAt = new Date(now.getTime() - (index + 1) * DAY_MS - (year === -1 ? 365 * DAY_MS : 0));
          return [{
            ...membership,
            id: `${family.id}-adhesion-${index + 1}`,
            familyId: family.id,
            schoolYearId: schoolYear.id,
            joinedAt,
            helloAssoRef: membership.origin === 'HELLOASSO' ? `${family.id}-${index + 1}` : null,
            feeCents: schoolYear.feeCents ?? FEE_CENTS,
            paymentReceivedAt: isReceived ? joinedAt : null,
            // Demonstration data: nobody is mailed about its double.
            doubleMailedAt: now,
          }];
        }),
      ),
      skipDuplicates: true,
      select: { id: true },
    });
    await recordCreations(audit, 'MEMBERSHIP', 'Adhésion de démonstration créée', memberships);

    // What HelloAsso would have sent: one of each result, about invented people.
    const received = new Date(now.getTime() - DAY_MS);
    await tx.helloAssoNotification.createMany({
      data: [
        {
          id: 'demo-notification-traitee',
          receivedAt: received,
          eventType: 'Order',
          body: { eventType: 'Order', data: { formSlug: 'demonstration', items: [{ id: 'demo-famille-demo-2', type: 'Membership' }] } },
          itemRefs: ['demo-famille-demo-2'],
          result: 'PROCESSED',
          processedAt: received,
        },
        {
          id: 'demo-notification-ignoree',
          receivedAt: new Date(received.getTime() + 60_000),
          eventType: 'Form',
          body: { eventType: 'Form', data: { formSlug: 'demonstration' } },
          itemRefs: [],
          result: 'IGNORED',
          message: 'Notification de formulaire : rien à enregistrer.',
          processedAt: received,
        },
        {
          id: 'demo-notification-erreur',
          receivedAt: new Date(received.getTime() + 120_000),
          eventType: 'Order',
          body: { eventType: 'Order', data: { formSlug: 'demonstration' } },
          itemRefs: [],
          result: 'ERROR',
          message: 'Commande illisible : la notification ne suit pas le format attendu.',
          processedAt: received,
        },
      ],
      skipDuplicates: true,
    });
    const proposals = await tx.proposedChange.createManyAndReturn({
      data: [
        {
          id: 'demo-modification-telephone',
          guardianId: 'demo-sam',
          field: 'phone',
          currentValue: '+33600000002',
          proposedValue: '+33600000012',
          membershipId: 'demo-famille-bernard-adhesion-2',
        },
      ],
      skipDuplicates: true,
      select: { id: true },
    });
    await recordCreations(audit, 'PROPOSED_CHANGE', 'Modification proposée de démonstration créée', proposals);

    // Probable duplicates, each waiting for a person to decide, and a couple that is not one.
    const people = await tx.guardian.createManyAndReturn({
      data: [
        // One address, two first names through a record without one: strong, to decide.
        { id: 'demo-doublon-maxime', firstName: 'Maxime', lastName: 'Petit', email: 'maxime.petit@example.org' },
        { id: 'demo-doublon-sans-prenom', firstName: '', lastName: 'Petit', email: 'maxime.petit@example.org', phone: '+33600000020' },
        { id: 'demo-doublon-max', firstName: 'Max', lastName: 'Petit', phone: '+33600000020' },
        // The same name only.
        { id: 'demo-doublon-charlie-1', firstName: 'Charlie', lastName: 'Fontaine' },
        { id: 'demo-doublon-charlie-2', firstName: 'Charlie', lastName: 'Fontaine', email: 'charlie.fontaine@example.org' },
        // A couple on one address: never a duplicate.
        { id: 'demo-couple-alix', firstName: 'Alix', lastName: 'Garnier', email: 'famille.garnier@example.org' },
        { id: 'demo-couple-eden', firstName: 'Eden', lastName: 'Garnier', email: 'famille.garnier@example.org' },
      ],
      skipDuplicates: true,
      select: { id: true },
    });
    await recordCreations(audit, 'GUARDIAN', 'Personne de démonstration créée', people);

    // The lists of this year: one shows its head of list, who has an account; the other nobody.
    await tx.guardian.createMany({ data: [{ id: HEAD_OF_LIST_PERSON, firstName: 'Morgan', lastName: 'Démo' }], skipDuplicates: true });
    const current = await tx.schoolYear.findUnique({ where: { firstYear: currentFirstYear(now) } });
    const lists = current
      ? await tx.electoralList.createManyAndReturn({
          data: [
            {
              id: 'demo-liste-daudet',
              schoolId: schools.get('alphonse-daudet') ?? '',
              schoolYearId: current.id,
              registered: 320,
              voters: 98,
              blankOrInvalid: 6,
              seats: 5,
              seatsAlpe: 3,
              seatsFcpe: 2,
              shown: 'HEAD_OF_LIST' as const,
              nameFormat: 'INITIAL' as const,
              contactEmails: ['liste.daudet@example.org'],
            },
            { id: 'demo-liste-verne', schoolId: schools.get('jules-verne') ?? '', schoolYearId: current.id },
          ].filter(({ schoolId }) => schoolId),
          skipDuplicates: true,
          select: { id: true },
        })
      : [];
    await tx.candidate.createMany({
      data: lists.some(({ id }) => id === 'demo-liste-daudet')
        ? [
            { listId: 'demo-liste-daudet', position: 1, firstName: 'Morgan', lastName: 'Démo', role: 'HEAD_OF_LIST', result: 'TITULAR', guardianId: HEAD_OF_LIST_PERSON },
            // Their family's cheque has not come: to remind.
            { listId: 'demo-liste-daudet', position: 2, firstName: 'Sam', lastName: 'Bernard', result: 'TITULAR', guardianId: 'demo-sam' },
            { listId: 'demo-liste-daudet', position: 3, firstName: 'Alex', lastName: 'Démo', result: 'SUBSTITUTE', guardianId: 'demo-alex' },
          ]
        : [],
    });
    if (lists.some(({ id }) => id === 'demo-liste-verne')) {
      await tx.candidate.create({ data: { listId: 'demo-liste-verne', position: 1, firstName: 'Dominique', lastName: 'Démo', role: 'HEAD_OF_LIST', guardianId: 'demo-dominique' } });
    }
    await recordCreations(audit, 'ELECTORAL_LIST', 'Liste électorale de démonstration créée', lists);

    // A community and its channels, as the workflows would have synchronised them.
    await tx.community.createMany({ data: [{ id: 'demo-communaute', name: 'ALPE Plaisance', whatsappJid: 'demo-communaute@g.us' }], skipDuplicates: true });
    await tx.channel.createMany({
      data: [
        { id: 'demo-canal-adherents', communityId: 'demo-communaute', name: 'Adhérents', whatsappJid: 'demo-adherents@g.us', kind: 'CHANNEL', population: 'MEMBERS', requestHandling: 'ACCEPT_IF_CONFORM', isMonitored: true, approvalRequired: true },
        { id: 'demo-canal-bureau', communityId: 'demo-communaute', name: 'Bureau', whatsappJid: 'demo-bureau@g.us', kind: 'CHANNEL', population: 'BUREAU', requestHandling: 'MANUAL', isMonitored: true, approvalRequired: true },
        { id: 'demo-canal-annonces', communityId: 'demo-communaute', name: 'Annonces', whatsappJid: 'demo-annonces@g.us', kind: 'ANNOUNCEMENTS' },
      ],
      skipDuplicates: true,
    });
    // The archived notifications are their own trace.
    audit.nothingToRecord();
    return count;
  });
}

/**
 * Sets the settings, the photos of this year's team and a few messages, where nothing is set yet.
 * After the people and the files.
 */
export async function seedDemoSettings(db: Database, config: AppConfig, now = new Date()): Promise<number> {
  refuseUnlessAsked(config);
  let count = 0;
  if ((await db.settings.count()) === 0) {
    await updateSettings(db, SYSTEM, DEMO_SETTINGS);
    count += 1;
  }
  const firstYear = currentFirstYear(now);
  for (const [person, photoId] of DEMO_PHOTOS) {
    const mandate = await db.mandate.findFirst({
      where: { guardianId: person, schoolYear: { firstYear }, photoId: null },
      select: { id: true },
    });
    if (!mandate) continue;
    await updateMandate(db, SYSTEM, mandate.id, { photoId });
    count += 1;
  }
  const messages = await writeWithAudit(db, SYSTEM, async (tx, audit) => {
    const created = await tx.contactMessage.createManyAndReturn({
      data: DEMO_MESSAGES.map(({ daysAgo, ...message }) => ({
        ...message,
        receivedAt: new Date(now.getTime() - daysAgo * DAY_MS),
        ...(message.state === 'HANDLED' && { handledAt: now }),
      })),
      skipDuplicates: true,
      select: { id: true },
    });
    if (created.length === 0) audit.nothingToRecord();
    return recordCreations(audit, 'CONTACT_MESSAGE', 'Message de contact de démonstration créé', created);
  });
  const management = await writeWithAudit(db, SYSTEM, async (tx, audit) => {
    // Who came to an internal meeting of the year.
    const meeting = await tx.event.findUnique({ where: { slug: 'preparation-conseils' }, select: { id: true } });
    const present = await tx.guardian.findMany({ where: { id: { in: ['demo-dominique', 'demo-sam', 'demo-alex'] } }, select: { id: true } });
    const attended = meeting
      ? await tx.attendance.createMany({ data: present.map(({ id }) => ({ eventId: meeting.id, guardianId: id })), skipDuplicates: true })
      : { count: 0 };
    // A year before the site, typed from the association's own counts.
    const typed = await tx.annualArchive.createMany({
      data: [
        {
          firstYear: firstYear - 3,
          origin: 'TYPED',
          counts: {
            memberFamilies: 164,
            byPath: [{ key: 'REJOINED', count: 102 }, { key: 'NEW', count: 55 }, { key: 'RETURNING', count: 7 }],
            bySchool: [{ key: 'Alphonse Daudet', count: 48 }, { key: 'Jules Verne', count: 41 }, { key: 'La Rivière', count: 30 }, { key: 'OTHERS', count: 45 }],
            bySchoolType: [{ key: 'ELEMENTARY', count: 70 }, { key: 'MIDDLE', count: 52 }, { key: 'PRIMARY', count: 30 }, { key: 'HIGH', count: 12 }],
            byLevel: [],
            childrenBySchool: [],
            childrenByLevel: [],
            membershipsByMeans: [{ key: 'CARD', count: 151 }, { key: 'CHEQUE', count: 9 }, { key: 'OTHERS', count: 4 }],
            feesCents: 164_000,
            donationsCents: 12_500,
          },
        },
      ],
      skipDuplicates: true,
    });
    if (attended.count + typed.count === 0) {
      audit.nothingToRecord();
      return 0;
    }
    await audit.record({ action: 'CREATE', objectType: 'ATTENDANCE', objectId: meeting?.id ?? 'demo', summary: 'Présences et archive de démonstration créées' });
    return attended.count + typed.count;
  });
  return count + messages + management;
}

if (import.meta.main) {
  const config = loadConfig();
  await runSeed(config, async (db) => {
    // People first: an account is linked to one of them.
    const reference = await seedDemoReference(db, config);
    const families = await seedDemoFamilies(db, config);
    const accounts = await seedDemoAccounts(db, config);
    const files = await seedDemoMedia(db, config);
    const content = await seedDemoContent(db, config);
    const settings = await seedDemoSettings(db, config);
    return `Demonstration data created: ${accounts} accounts, ${families} families, ${files} files, ${content} contents, ${reference + settings} other records.`;
  });
}
