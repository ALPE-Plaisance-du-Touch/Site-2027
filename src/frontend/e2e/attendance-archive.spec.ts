import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

/** A year before the site for each run side by side. */
const pastYear = (info: TestInfo, javaScriptEnabled: boolean) => 2001 + (info.project.name === 'phone' ? 2 : 0) + (javaScriptEnabled ? 0 : 1);

test.describe('attendance and archive', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;
  const people: string[] = [];
  const archives: number[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    // A person goes with their attendance.
    for (const id of people.splice(0)) await admin.delete(`/api/guardians/${id}`);
    for (const year of archives.splice(0)) await admin.delete(`/api/archives/${year}`);
    await admin.dispose();
  });

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('the bureau ticks who came to an internal meeting, read on the person', async ({ page }) => {
        const lastName = `Present${randomUUID().slice(0, 6)}`;
        const created = await admin.post('/api/guardians', { data: { firstName: 'Camille', lastName } });
        const { id } = (await created.json()) as { id: string };
        people.push(id);

        await page.goto('/admin/presences');
        await page.getByRole('link', { name: 'Préparation des conseils d’école' }).click();
        await expect(title(page)).toHaveText('Présences · Préparation des conseils d’école');
        await page.getByLabel('Rechercher une personne').fill(lastName);
        await page.getByRole('button', { name: 'Filtrer' }).click();
        await page.getByLabel(`Camille ${lastName}`).check();
        await page.getByRole('button', { name: 'Enregistrer les présences' }).click();
        await expect(notice(page)).toContainText('Présences enregistrées');
        await expect(page.getByRole('group', { name: 'Présents' }).getByLabel(`Camille ${lastName}`)).toBeChecked();

        await page.goto(`/admin/mandats/personnes/${id}`);
        await expect(page.getByRole('link', { name: 'Préparation des conseils d’école' })).toBeVisible();
      });

      test('the bureau types the counts of a year before the site', async ({ page }, info) => {
        const year = pastYear(info, javaScriptEnabled);
        await admin.delete(`/api/archives/${year}`);
        archives.push(year);

        await page.goto('/admin/archives');
        await page.getByLabel('Première année').fill(String(year));
        await page.getByRole('button', { name: 'Ouvrir cette année' }).click();
        await expect(title(page)).toHaveText(`Archive ${year}-${year + 1}`);
        await page.getByLabel('Familles adhérentes').fill('120');
        await page.getByLabel('Cotisations, en euros').fill('1200');
        await page.getByLabel('Familles par parcours (facultatif)').fill('Nouvelle : 40\nRéadhésion : 78\nRetour : 2');
        await page.getByRole('button', { name: 'Enregistrer l’archive' }).click();
        await expect(notice(page)).toContainText('Archive enregistrée');

        const paths = page.getByRole('table', { name: 'Familles par parcours' });
        await expect(paths.getByRole('row')).toHaveCount(4);
        await expect(paths.getByRole('row', { name: /Autres \(moins de 5 chacun\) 2/ })).toBeVisible();
        await expect(page.getByText('120 familles adhérentes')).toBeVisible();
      });
    });
  }
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the attendance nor the archive', async ({ page }) => {
    await page.goto('/admin/presences');
    await expect(title(page)).not.toHaveText(/^Présences/);
    await page.goto('/admin/archives');
    await expect(title(page)).not.toHaveText('Archive annuelle');
  });
});
