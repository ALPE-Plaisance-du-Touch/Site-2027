import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

test.describe('memberships', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;
  const memberships: string[] = [];
  const families: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    // Memberships first: a family that joined is kept.
    for (const id of memberships.splice(0)) await admin.delete(`/api/memberships/${id}`);
    for (const id of families.splice(0)) await admin.delete(`/api/families/${id}`);
    await admin.dispose();
  });

  async function newFamily(): Promise<{ id: string; name: string }> {
    const name = `Essai${randomUUID().slice(0, 6)}`;
    const response = await admin.post('/api/families', { data: { name, parent: { firstName: 'Camille', lastName: name } } });
    expect(response.ok()).toBe(true);
    const { id } = (await response.json()) as { id: string };
    families.push(id);
    return { id, name };
  }

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('a cheque typed by hand waits, then is marked received from the list', async ({ page }) => {
        const family = await newFamily();
        await page.goto(`/admin/familles/${family.id}`);
        await page.getByRole('link', { name: 'Saisir une adhésion' }).click();
        await expect(title(page)).toHaveText('Nouvelle adhésion');

        await page.getByLabel('Mode de règlement').selectOption({ label: 'Chèque' });
        await page.getByLabel('Commentaire interne (facultatif)').fill('Chèque n° 1234');
        await page.getByRole('button', { name: 'Enregistrer l’adhésion' }).click();
        await expect(title(page)).toHaveText(/^Adhésion \d{4}-\d{4}$/);
        await expect(notice(page)).toContainText('Adhésion enregistrée');
        memberships.push(decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? ''));
        await expect(page.getByText('Saisie manuelle')).toBeVisible();
        await expect(page.getByText('Pas encore reçu')).toBeVisible();

        await page.goto('/admin/adhesions?vue=a-recevoir');
        await page.getByRole('button', { name: `Reçu : chèque de la famille ${family.name}` }).click();
        await expect(notice(page)).toContainText('Règlement reçu');
        await expect(page.getByRole('button', { name: `Reçu : chèque de la famille ${family.name}` })).toHaveCount(0);

        await page.getByRole('link', { name: 'Toutes' }).click();
        await page.getByRole('link', { name: family.name, exact: true }).click();
        await expect(page.getByText(/^Reçu le .+, marqué par /)).toBeVisible();
        await expect(page.getByLabel('Statut')).toHaveValue('VALIDATED');
      });
    });
  }

  test('show the doubles, the schools to handle and the families to remind', async ({ page }) => {
    await page.goto('/admin/adhesions');
    await page.getByRole('link', { name: /^Doubles adhésions/ }).click();
    await expect(page.locator('a[href="/admin/adhesions/demo-famille-noa-adhesion-1"]')).toBeVisible();
    await expect(page.getByText('Double', { exact: true }).first()).toBeVisible();

    await page.getByRole('link', { name: /^Établissements à traiter/ }).click();
    await expect(page.locator('a[href="/admin/adhesions/demo-famille-noa-adhesion-2"]')).toBeVisible();

    await page.goto('/admin/relances');
    await expect(title(page)).toHaveText('Relances');
    const families = page.getByRole('table', { name: /^Familles (à renouveler|non réadhérentes)$/ });
    await expect(families.getByRole('link', { name: 'Roux', exact: true })).toBeVisible();
    await expect(families.getByRole('link', { name: 'Bernard', exact: true })).toHaveCount(0);
  });

  test('the family record tells its quality and lists its memberships', async ({ page }) => {
    await page.goto('/admin/familles/demo-famille-demo');
    const panel = page.getByRole('heading', { name: 'Adhésions', exact: true }).locator('xpath=..');
    await expect(panel.getByText('Adhérente', { exact: true })).toBeVisible();
    await expect(panel.getByRole('table', { name: 'Adhésions de la famille' }).getByRole('row')).toHaveCount(3);
  });

  test('the dashboard points at what waits', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('link', { name: /doubles? adhésions? à traiter/ })).toBeVisible();
  });
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the memberships', async ({ page }) => {
    await page.goto('/admin/adhesions');
    await expect(title(page)).not.toHaveText(/^Adhésions/);
    await page.goto('/admin/relances');
    await expect(title(page)).not.toHaveText('Relances');
  });
});
