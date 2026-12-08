import { randomUUID } from 'node:crypto';
import { writeAccounts } from '../accounts/accounts.js';
import type { AuditEntry, AuditRecorder } from '../audit/audit.js';
import { loadConfig, type AppConfig } from '../config.js';
import type { Database } from '../db.js';
import type {
  GoverningBody,
  MandateFunction,
  Prisma,
  Role,
  SchoolType,
} from '../generated/prisma/client.js';
import { writeMandates } from '../reference/guardians.js';
import { currentFirstYear } from '../reference/school-years.js';
import { runSeed } from './run.js';

const SYSTEM = { type: 'SYSTEM' } as const;

// Fixed identifiers: running again finds what is already there.
const BUREAU_PERSON = 'demo-charlie';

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

/** Creates the demonstration accounts that are missing, and leaves the others as they are. */
export async function seedDemoAccounts(db: Database, config: AppConfig): Promise<number> {
  refuseUnlessAsked(config);
  const people = await db.guardian.findMany({
    where: { id: BUREAU_PERSON, account: null },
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

if (import.meta.main) {
  const config = loadConfig();
  await runSeed(config, async (db) => {
    // People first: an account is linked to one of them.
    const reference = await seedDemoReference(db, config);
    const accounts = await seedDemoAccounts(db, config);
    return `Demonstration data created: ${accounts} accounts, ${reference} other records.`;
  });
}
