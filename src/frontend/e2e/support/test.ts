import { randomUUID } from 'node:crypto';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

export { expect };

type Role = 'READER' | 'EDITOR' | 'ADMIN';

/** Where accounts.setup.ts keeps the session of each demonstration account. */
export const SESSIONS = {
  admin: 'test-results/.sessions/admin.json',
  editeur: 'test-results/.sessions/editeur.json',
  lecteur: 'test-results/.sessions/lecteur.json',
} as const;

/** Notes everything a visitor's browser must never report or send. */
function watch(context: BrowserContext, siteOrigin: string): string[] {
  const problems: string[] = [];
  context.on('console', (message) => {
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
    const admin = await playwright.request.newContext({
      baseURL,
      storageState: SESSIONS.admin,
      extraHTTPHeaders: { origin: baseURL ?? '' },
    });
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

export async function askForLink(page: Page, address: string): Promise<void> {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(address);
  await page.getByRole('button', { name: 'Recevoir un lien de connexion' }).click();
}

/** Opens the menu where it is folded. */
export async function unfoldMenu(page: Page): Promise<void> {
  const menu = page.locator('summary', { hasText: 'Menu' });
  if (await menu.isVisible()) await menu.click();
}
