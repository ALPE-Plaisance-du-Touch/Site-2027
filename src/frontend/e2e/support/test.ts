import { randomInt, randomUUID } from 'node:crypto';
import { signInLink } from './mailpit';
import {
  test as base,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test';

export { expect };

type Role = 'READER' | 'EDITOR' | 'ADMIN';

/** Where accounts.setup.ts keeps the session of each demonstration account. */
export const SESSIONS = {
  admin: 'test-results/.sessions/admin.json',
  editeur: 'test-results/.sessions/editeur.json',
  lecteur: 'test-results/.sessions/lecteur.json',
  // A reader whose rights come from a mandate of the bureau only.
  bureau: 'test-results/.sessions/bureau.json',
  // A reader whose rights come from heading the list of a school this year only.
  'tete-de-liste': 'test-results/.sessions/tete-de-liste.json',
} as const;

/** Calls the API as one of the demonstration accounts, as the site itself would. */
export async function apiAs(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  session: keyof typeof SESSIONS,
): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL,
    storageState: SESSIONS[session],
    extraHTTPHeaders: { origin: baseURL ?? '' },
  });
}

/**
 * Addresses that answer 404 on purpose, with every address below them: the site's « introuvable »
 * page, where every missing content leads.
 */
export const EXPECTED_MISSING = ['/une-adresse-qui-n-existe-pas', '/introuvable'];

/** The page that tells a visitor beyond the limit to wait: a 429 on purpose. */
const TOO_MANY = '/trop-de-demandes';

const isExpectedRefusal = (url: string) => {
  const { pathname } = new URL(url);
  return [...EXPECTED_MISSING, TOO_MANY].some((path) => pathname === path || pathname.startsWith(`${path}/`));
};

/** Notes everything a visitor's browser must never report or send. */
function watch(context: BrowserContext, siteOrigin: string): string[] {
  const problems: string[] = [];
  context.on('console', (message) => {
    const { url } = message.location();
    if (message.text().startsWith('Failed to load resource') && url && isExpectedRefusal(url)) return;
    // Refusals of the security policy come here too.
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  context.on('weberror', (error) => problems.push(error.error().message));
  context.on('request', (request) => {
    const { origin, protocol } = new URL(request.url());
    if (protocol.startsWith('http') && origin !== siteOrigin) {
      problems.push(`Request to another site: ${request.url()}`);
    }
  });
  return problems;
}

interface Fixtures {
  /** Automatic: fails any test during which the browser reported something. */
  cleanBrowser: void;
  /** Creates an account with an address nobody else uses, and returns that address. */
  newAccount: (role: Role) => Promise<string>;
}

export const test = base.extend<Fixtures>({
  cleanBrowser: [
    async ({ context, baseURL }, run) => {
      const problems = watch(context, new URL(baseURL ?? '').origin);
      await run();
      expect(problems, 'reported by the browser').toEqual([]);
    },
    { auto: true },
  ],
  newAccount: async ({ playwright, baseURL }, run) => {
    const admin = await apiAs(playwright, baseURL, 'admin');
    await run(async (role) => {
      const email = uniqueAddress();
      const response = await admin.post('/api/accounts', { data: { name: 'Essai', email, role } });
      expect(response.status()).toBe(201);
      return email;
    });
    await admin.dispose();
  },
});

export function uniqueAddress(): string {
  return `essai-${randomUUID()}@example.org`;
}

/** In the documentation range, each in a network of its own: the API counts an IPv6 network as one visitor. */
export const visitorAddress = () => `2001:db8:${randomInt(0xffff).toString(16)}:${randomInt(0xffff).toString(16)}::1`;

/** As a visitor of its own: the API limits sign-ins by network, and tests run side by side. */
export async function askForLink(page: Page, address: string): Promise<void> {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': visitorAddress() });
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(address);
  await page.getByRole('button', { name: 'Recevoir un lien de connexion' }).click();
}

/** Signs in a page with the link sent to an address that has received no other. */
export async function signInAs(page: Page, address: string): Promise<void> {
  await askForLink(page, address);
  await page.goto(await signInLink(address));
  await page.getByRole('button', { name: 'Me connecter' }).click();
  await page.waitForURL(/\/admin/);
}

/** Opens the menu where it is folded. */
export async function unfoldMenu(page: Page): Promise<void> {
  const menu = page.locator('summary', { hasText: 'Menu' });
  if (await menu.isVisible()) await menu.click();
}
