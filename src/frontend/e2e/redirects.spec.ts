import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** Where an address leads, without following it: Next.js gives an address of the site as a path. */
async function answerOf(request: APIRequestContext, path: string) {
  const response = await request.get(path, { maxRedirects: 0 });
  return { status: response.status(), location: response.headers().location ?? null };
}

test.describe('a former address', () => {
  test('of the demonstration answers 301 to its page, whatever its case, slash and query', async ({ page }) => {
    for (const path of ['/lassociation/lequipe-alpe/', '/LASSOCIATION/lequipe-alpe', '/lassociation/lequipe-alpe/?utm=x']) {
      const { status, location } = await answerOf(page.request, path);
      expect(status, path).toBe(301);
      expect(location, path).toBe('/association/equipe');
    }
    await page.goto('/lassociation/lequipe-alpe/');
    await expect(page).toHaveURL(/\/association\/equipe$/);
    await expect(title(page)).toContainText('quipe');
  });

  test('of the demonstration may be temporary', async ({ page }) => {
    const { status, location } = await answerOf(page.request, '/adherer/');
    expect(status).toBe(302);
    expect(location).toBe('/adhesion');
  });
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`an administrator ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
    test.use({ storageState: SESSIONS.admin, javaScriptEnabled });

    test('adds, changes and deletes a redirect', async ({ page }) => {
      const source = `/essai-${randomUUID()}/`;
      const stored = source.replace(/\/$/, '');

      await page.goto('/admin/redirections');
      await page.getByRole('link', { name: 'Ajouter une redirection' }).click();
      await expect(title(page)).toHaveText('Nouvelle redirection');
      await page.getByLabel('Ancienne adresse').fill(source);
      await page.getByLabel('Destination').fill('/association/equipe');
      await page.getByRole('button', { name: 'Ajouter la redirection' }).click();
      await expect(page).toHaveURL(/fait=redirection-creee/);
      await expect.poll(() => answerOf(page.request, source)).toEqual({
        status: 301,
        location: expect.stringMatching(/\/association\/equipe$/),
      });

      // The same address again is refused on its field.
      await page.goto('/admin/redirections/nouvelle');
      await page.getByLabel('Ancienne adresse').fill(stored.toUpperCase());
      await page.getByLabel('Destination').fill('/contact');
      await page.getByRole('button', { name: 'Ajouter la redirection' }).click();
      await expect(page.getByText('Cette ancienne adresse est déjà redirigée')).toBeVisible();

      await page.goto(`/admin/redirections?recherche=${encodeURIComponent(stored)}`);
      await page.getByRole('link', { name: stored, exact: true }).click();
      await expect(title(page)).toHaveText('Redirection');
      await page.getByLabel('Destination').fill('/contact');
      await page.getByLabel('Temporaire (302)').check();
      await page.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(page).toHaveURL(/fait=redirection-modifiee/);
      await expect.poll(() => answerOf(page.request, source)).toEqual({
        status: 302,
        location: expect.stringMatching(/\/contact$/),
      });

      await page.goto(`/admin/redirections?recherche=${encodeURIComponent(stored)}`);
      await page.getByRole('link', { name: stored, exact: true }).click();
      await expect(title(page)).toHaveText('Redirection');
      await page.getByRole('link', { name: 'Supprimer', exact: true }).click();
      await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
      await expect(page).toHaveURL(/fait=redirection-supprimee/);
      // As any address the site does not know.
      await expect.poll(async () => (await answerOf(page.request, source)).location ?? '').not.toMatch(/\/contact$/);
    });
  });
}

test.describe('an editor', () => {
  test.use({ storageState: SESSIONS.editeur });

  test('cannot open « Redirections »', async ({ page }) => {
    await page.goto('/admin/redirections');
    await expect(title(page)).toHaveText('Accès refusé');
  });
});
