import { writeWithAudit, type AuditAuthor, type AuditChange } from '../audit/audit.js';
import type { KeyFigure } from '../content/actions.js';
import type { Database } from '../db.js';
import type { MandateFunction, Prisma } from '../generated/prisma/client.js';

/** The record every read and write targets: a check in the database refuses any other. */
const SETTINGS_ID = 1;

/** The functions that may have an address of the association, set once for every year. */
export const FUNCTIONS_WITH_ROLE_EMAIL = [
  'PRESIDENT',
  'VICE_PRESIDENT_HIGH',
  'VICE_PRESIDENT_MIDDLE',
  'VICE_PRESIDENT_PRIMARY',
  'TREASURER',
  'DEPUTY_TREASURER',
  'SECRETARY',
  'DEPUTY_SECRETARY',
  'WEBMASTER',
  'COMMUNICATION',
  'TECHNICAL_COMMISSION',
  'MENU_COMMISSION',
] as const satisfies readonly MandateFunction[];

export type RoleEmails = Partial<Record<(typeof FUNCTIONS_WITH_ROLE_EMAIL)[number], string>>;

export interface SiteSettings {
  contactEmail: string | null;
  roleEmails: RoleEmails;
  keyFigures: KeyFigure[];
  facebookUrl: string | null;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  helloAssoOrganization: string | null;
  membersChannelUrl: string | null;
}

/** Every field, and how the audit log names it. */
const FIELDS = {
  contactEmail: 'adresse de contact générale',
  roleEmails: 'adresses de fonction',
  keyFigures: 'chiffres clés',
  facebookUrl: 'Facebook',
  instagramUrl: 'Instagram',
  linkedinUrl: 'LinkedIn',
  helloAssoOrganization: 'organisation HelloAsso',
  membersChannelUrl: 'lien du groupe des adhérents',
} as const satisfies Record<keyof SiteSettings, string>;

/** Values the log may keep: addresses are left out, and the figures are too long to be useful. */
const LOGGED_VALUES: ReadonlySet<keyof SiteSettings> = new Set([
  'facebookUrl',
  'instagramUrl',
  'linkedinUrl',
  'helloAssoOrganization',
]);

const DEFAULTS: SiteSettings = {
  contactEmail: null,
  roleEmails: {},
  keyFigures: [],
  facebookUrl: null,
  instagramUrl: null,
  linkedinUrl: null,
  helloAssoOrganization: null,
  membersChannelUrl: null,
};

type StoredSettings = Prisma.SettingsGetPayload<object>;

function present({ id: _id, updatedAt: _updatedAt, roleEmails, keyFigures, ...fields }: StoredSettings): SiteSettings {
  return {
    ...fields,
    roleEmails: roleEmails as RoleEmails,
    keyFigures: keyFigures as unknown as KeyFigure[],
  };
}

/** The settings, or their defaults until an administrator sets them. */
export async function readSettings(db: Pick<Database, 'settings'>): Promise<SiteSettings> {
  const stored = await db.settings.findUnique({ where: { id: SETTINGS_ID } });
  return stored ? present(stored) : DEFAULTS;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function updateSettings(
  db: Database,
  author: AuditAuthor,
  input: Partial<SiteSettings>,
): Promise<SiteSettings> {
  return writeWithAudit(db, author, async (tx, audit) => {
    // Creates the record on the first write, then holds it until the end of this one.
    await tx.$executeRaw`INSERT INTO settings (id, "updatedAt") VALUES (${SETTINGS_ID}, now()) ON CONFLICT (id) DO NOTHING`;
    await tx.$queryRaw`SELECT id FROM settings WHERE id = ${SETTINGS_ID} FOR UPDATE`;
    const before = await readSettings(tx);
    const after = { ...before, ...input };
    const changed = (Object.keys(FIELDS) as (keyof SiteSettings)[]).filter(
      (field) => !same(after[field], before[field]),
    );
    if (changed.length === 0) {
      audit.nothingToRecord();
      return before;
    }

    const { roleEmails, keyFigures, ...fields } = after;
    const stored = await tx.settings.update({
      where: { id: SETTINGS_ID },
      data: {
        ...fields,
        roleEmails: roleEmails as Prisma.InputJsonValue,
        keyFigures: keyFigures as unknown as Prisma.InputJsonValue,
      },
    });
    const textOf = (value: unknown) => (value === null ? null : String(value));
    await audit.record({
      action: 'UPDATE',
      objectType: 'SETTINGS',
      objectId: String(SETTINGS_ID),
      summary: `Réglages modifiés : ${changed.map((field) => FIELDS[field]).join(', ')}`,
      changes: changed.map(
        (field): AuditChange =>
          LOGGED_VALUES.has(field)
            ? { field, from: textOf(before[field]), to: textOf(after[field]) }
            : { field },
      ),
    });
    return present(stored);
  });
}
