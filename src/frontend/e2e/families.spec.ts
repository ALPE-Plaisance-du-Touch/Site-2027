import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

test.describe('families', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;
  const created: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    for (const id of created.splice(0)) {
      // Its parents stay known when a family goes: they go as well, not to leave look-alikes behind.
      const family = await admin.get(`/api/families/${id}`);
      const parents = family.ok() ? ((await family.json()) as { guardians: { id: string }[] }).guardians : [];
      await admin.delete(`/api/families/${id}`);
      for (const parent of parents) await admin.delete(`/api/guardians/${parent.id}`);
    }
    await admin.dispose();
  });

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('a member of the bureau creates a family, finds it by phone and adds a child', async ({ page }) => {
        const lastName = `Essai${randomUUID().slice(0, 6)}`;
        await page.goto('/admin/familles');
        await page.getByRole('link', { name: 'Nouvelle famille' }).click();
        await expect(title(page)).toHaveText('Nouvelle famille');

        await page.getByLabel('Prénom').fill('Camille');
        await page.getByLabel('Nom de famille').fill(lastName);
        await page.getByLabel('Téléphone (facultatif)').fill('06 12 34 56 78');
        await page.getByRole('button', { name: 'Créer la famille' }).click();
        await expect(title(page)).toHaveText(`Famille ${lastName}`);
        await expect(notice(page)).toContainText('Famille créée');
        created.push(decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? ''));
        await expect(page.getByLabel('Téléphone (facultatif)').first()).toHaveValue('+33 6 12 34 56 78');

        const child = page.getByRole('heading', { name: 'Ajouter un enfant' }).locator('xpath=following-sibling::form[1]');
        await child.getByLabel('Établissement', { exact: true }).selectOption({ label: 'Alphonse Daudet (élémentaire)' });
        await child.getByLabel('Niveau (facultatif)').selectOption({ label: 'CE2' });
        await child.getByRole('button', { name: 'Ajouter l’enfant' }).click();
        await expect(notice(page)).toContainText('Enfant ajouté');
        await expect(page.getByRole('heading', { name: 'Enfant 1 : Alphonse Daudet, CE2' })).toBeVisible();

        await page.goto(`/admin/familles?recherche=${encodeURIComponent('0612345678')}`);
        await expect(page.getByRole('link', { name: lastName, exact: true })).toBeVisible();
      });
    });
  }

  test('explains a phone that is not one, and a third parent is not offered', async ({ page }) => {
    await page.goto('/admin/familles/nouvelle');
    await page.getByLabel('Prénom').fill('Camille');
    await page.getByLabel('Nom de famille').fill('Essai');
    await page.getByLabel('Téléphone (facultatif)').fill('12 34');
    await page.getByRole('button', { name: 'Créer la famille' }).click();
    await expect(page.getByLabel('Téléphone (facultatif)')).toHaveAccessibleDescription(/n’est pas valide/);

    await page.goto('/admin/familles/demo-famille-bernard');
    await expect(title(page)).toHaveText('Famille Bernard');
    await expect(page.getByRole('heading', { name: /^Ajouter le parent/ })).toHaveCount(0);
  });
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the families', async ({ page }) => {
    await page.goto('/admin/familles');
    await expect(title(page)).not.toHaveText('Familles');
    await expect(page.getByRole('main')).not.toContainText('Bernard');
  });
});
