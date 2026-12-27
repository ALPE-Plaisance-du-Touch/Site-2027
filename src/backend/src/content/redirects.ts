import { writeWithAudit, type AuditAuthor, type AuditChange, type Transaction } from '../audit/audit.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { Prisma, type Redirect } from '../generated/prisma/client.js';

/**
 * Former addresses of the site and where they lead now. The frontend answers them before any page,
 * so a redirect wins over a page of the same address.
 *
 * No target is ever a source: a redirect never leads to another one, so none can loop.
 */

export const MAX_ADDRESS_LENGTH = 2000;
export const MAX_BATCH = 500;

// Addresses the frontend never redirects: the home page, the API relay, its own files and the
// administration, which must stay reachable whatever the list holds.
const RESERVED = ['/api', '/_next', '/admin'];
// Nor the pages people sign in through and find themselves on. What was below them may be redirected.
const PERSONAL_PAGES = new Set(['/connexion', '/mon-compte', '/ma-famille']);

export interface RedirectInput {
  source: string;
  target: string;
  permanent?: boolean;
}

const FIELDS = { source: 'ancienne adresse', target: 'destination', permanent: 'type' } as const;

const refused = (code: string, message: string) => new ApiError(400, code, message);

/**
 * The path of an address as the frontend compares it: no host, query or fragment, decoded, lower
 * case, without a final slash. Null when it cannot be read. Kept identical to the frontend's
 * `lib/redirects.ts`.
 */
export function normalisePath(address: string): string | null {
  let path = address.trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  path = path.split(/[?#]/, 1)[0] ?? '';
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(path)) return null;
  path = path.toLowerCase().replace(/\/+$/, '');
  return path === '' ? '/' : path;
}

const isReserved = (path: string) =>
  path === '/' || PERSONAL_PAGES.has(path) || RESERVED.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

/** The source as stored, or a refusal naming why. */
export function sourceOf(address: string): string {
  const path = normalisePath(address);
  if (!path || path.length > MAX_ADDRESS_LENGTH) {
    throw refused('invalid_source', 'The former address must be a path, like /lassociation/');
  }
  if (isReserved(path)) {
    throw refused('reserved_source', 'The home page, /api, /_next, /admin, /connexion, /mon-compte and /ma-famille cannot be redirected');
  }
  return path;
}

/**
 * The target as stored: a path of the site, its path normalised and its query kept, or an https
 * address elsewhere. Plain http is refused: the site never sends a visitor to an unencrypted page.
 */
export function targetOf(address: string): { target: string; path: string | null } {
  const value = address.trim();
  if (/^https:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw refused('invalid_target', 'The destination is not a valid address');
    }
    if (!url.hostname || /\s/.test(value)) throw refused('invalid_target', 'The destination is not a valid address');
    return { target: url.toString(), path: null };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    throw refused('insecure_target', 'A destination elsewhere must start with https://');
  }
  const path = normalisePath(value);
  if (!path) throw refused('invalid_target', 'The destination must be a path of the site, like /association');
  const rest = value.slice(value.search(/[?#]|$/));
  return { target: `${path}${rest}`, path };
}

interface Checked {
  source: string;
  target: string;
  targetPath: string | null;
  permanent: boolean;
}

function check(input: RedirectInput, row?: number): Checked {
  const prefix = row === undefined ? '' : `Redirect ${row + 1}: `;
  try {
    const source = sourceOf(input.source);
    const { target, path } = targetOf(input.target);
    if (path === source) throw refused('target_is_source', 'A redirect cannot lead to its own address');
    return { source, target, targetPath: path, permanent: input.permanent ?? true };
  } catch (error) {
    if (error instanceof ApiError) throw new ApiError(error.statusCode, error.code, `${prefix}${error.message}`);
    throw error;
  }
}

/** Refuses what would make a redirect lead to another, against the stored ones and the batch. */
async function checkChains(tx: Transaction, rows: Checked[], ignoredId?: string): Promise<void> {
  // Writes to redirects are rare and administrative: one at a time keeps the rule true.
  await tx.$executeRaw`LOCK TABLE redirect IN SHARE ROW EXCLUSIVE MODE`;
  const others = { ...(ignoredId && { id: { not: ignoredId } }) };
  const sources = rows.map(({ source }) => source);
  const seen = new Set<string>();
  for (const source of sources) {
    if (seen.has(source)) throw new ApiError(409, 'source_taken', `${source} appears twice in the batch`);
    seen.add(source);
  }

  const targetPaths = rows.flatMap(({ targetPath }) => (targetPath ? [targetPath] : []));
  const redirected =
    targetPaths.find((path) => seen.has(path)) ??
    (targetPaths.length > 0
      ? (await tx.redirect.findFirst({ where: { ...others, source: { in: targetPaths } }, select: { source: true } }))
          ?.source
      : undefined);
  if (redirected) {
    throw refused('target_is_source', `The destination ${redirected} is itself redirected: lead to its destination instead`);
  }

  const pointing = await tx.redirect.findFirst({
    where: {
      ...others,
      OR: sources.flatMap((source) => [
        { target: source },
        { target: { startsWith: `${source}?` } },
        { target: { startsWith: `${source}#` } },
      ]),
    },
    select: { source: true, target: true },
  });
  if (pointing) {
    throw refused(
      'source_is_target',
      `${pointing.source} already leads to this address: change that redirect rather than adding a second step`,
    );
  }
}

const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

async function findRedirect(tx: Transaction, id: string): Promise<Redirect> {
  const redirect = await tx.redirect.findUnique({ where: { id } });
  if (!redirect) throw new ApiError(404, 'not_found', 'Redirect not found');
  return redirect;
}

/** One redirect, or up to 500 in one call and one line of the log: all of them, or none. */
export async function createRedirects(
  db: Database,
  author: AuditAuthor,
  inputs: RedirectInput[],
): Promise<Redirect[]> {
  const rows = inputs.map((input, row) => check(input, inputs.length > 1 ? row : undefined));
  try {
    return await writeWithAudit(db, author, async (tx, audit) => {
      await checkChains(tx, rows);
      const taken = await tx.redirect.findFirst({
        where: { source: { in: rows.map(({ source }) => source) } },
        select: { source: true },
      });
      if (taken) throw new ApiError(409, 'source_taken', `${taken.source} is already redirected`);
      const created = await tx.redirect.createManyAndReturn({
        data: rows.map(({ source, target, permanent }) => ({ source, target, permanent })),
      });
      const [first] = created;
      await audit.record(
        created.length === 1 && first
          ? { action: 'CREATE', objectType: 'REDIRECT', objectId: first.id, summary: 'Redirection créée' }
          : { action: 'CREATE', objectType: 'REDIRECT', objectId: 'lot', summary: `${created.length} redirections créées` },
      );
      return created;
    });
  } catch (error) {
    if (isTaken(error)) throw new ApiError(409, 'source_taken', 'This former address is already redirected');
    throw error;
  }
}

export async function updateRedirect(
  db: Database,
  author: AuditAuthor,
  id: string,
  input: Partial<RedirectInput>,
): Promise<Redirect> {
  try {
    return await writeWithAudit(db, author, async (tx, audit) => {
      const before = await findRedirect(tx, id);
      const next = check({
        source: input.source ?? before.source,
        target: input.target ?? before.target,
        permanent: input.permanent ?? before.permanent,
      });
      const changed = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter((field) => next[field] !== before[field]);
      if (changed.length === 0) {
        audit.nothingToRecord();
        return before;
      }
      await checkChains(tx, [next], id);
      const redirect = await tx.redirect.update({
        where: { id },
        data: { source: next.source, target: next.target, permanent: next.permanent },
      });
      await audit.record({
        action: 'UPDATE',
        objectType: 'REDIRECT',
        objectId: id,
        summary: `Redirection modifiée : ${changed.map((field) => FIELDS[field]).join(', ')}`,
        changes: changed.map(
          (field): AuditChange => ({ field, from: String(before[field]), to: String(redirect[field]) }),
        ),
      });
      return redirect;
    });
  } catch (error) {
    if (isTaken(error)) throw new ApiError(409, 'source_taken', 'This former address is already redirected');
    throw error;
  }
}

export async function deleteRedirect(db: Database, author: AuditAuthor, id: string): Promise<void> {
  await writeWithAudit(db, author, async (tx, audit) => {
    await findRedirect(tx, id);
    await tx.redirect.delete({ where: { id } });
    await audit.record({ action: 'DELETE', objectType: 'REDIRECT', objectId: id, summary: 'Redirection supprimée' });
  });
}
