import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { signInLink } from './support/mailpit';
import { SESSIONS, apiAs, askForLink, expect, signInAs, test, uniqueAddress } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();
const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

interface Volunteer {
  accountId: string;
  guardianId: string;
  mandateId: string;
  address: string;
  lastName: string;
}

/** A member of the board of this year, with an account of their own. */
async function newVolunteer(admin: APIRequestContext): Promise<Volunteer> {
  const lastName = `Compte${randomUUID().slice(0, 6)}`;
  const address = uniqueAddress();
  const post = async (url: string, data: object) => {
    const response = await admin.post(url, { data });
    expect(response.status(), url).toBe(201);
    return ((await response.json()) as { id: string }).id;
  };
  const years = (await (await admin.get('/api/school-years?pageSize=100')).json()) as { items: { id: string; status: string }[] };
  const schoolYearId = years.items.find(({ status }) => status === 'current')?.id;
  const guardianId = await post('/api/guardians', { firstName: 'Camille', lastName });
  const mandateId = await post('/api/mandates', { schoolYearId, guardianId, function: 'BOARD_MEMBER', body: 'BOARD' });
  const accountId = await post('/api/accounts', { name: 'Essai', email: address, role: 'EDITOR', guardianId });
  return { accountId, guardianId, mandateId, address, lastName };
}

test.describe('« Mon compte »', () => {
  let admin: APIRequestContext;
  let volunteer: Volunteer;

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
    volunteer = await newVolunteer(admin);
  });

  test.afterEach(async () => {
    await admin.delete(`/api/accounts/${volunteer.accountId}/photo`);
    await admin.post(`/api/accounts/${volunteer.accountId}/disable`);
    await admin.delete(`/api/accounts/${volunteer.accountId}`);
    await admin.delete(`/api/mandates/${volunteer.mandateId}`);
    await admin.delete(`/api/guardians/${volunteer.guardianId}`);
    await admin.dispose();
  });

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('lets a volunteer change their name, consent and photo', async ({ page }) => {
        await signInAs(page, volunteer.address);
        await page.goto('/mon-compte');
        await expect(title(page)).toHaveText('Mon compte');
        await expect(section(page, 'Mes accès')).toContainText('Contenu et messages');
        await expect(section(page, 'Mes accès')).toContainText('Rôle d’éditeur');

        await page.getByLabel('Nom affiché').fill('Camille Essai');
        await page.getByRole('button', { name: 'Enregistrer mon nom' }).click();
        await expect(notice(page)).toHaveText('Nom enregistré');
        await expect(page.getByLabel('Nom affiché')).toHaveValue('Camille Essai');

        const photo = section(page, 'Ma photo');
        await photo.getByLabel('Choisir une photo').setInputFiles('e2e/fixtures/photo.jpg');
        await photo.getByRole('button', { name: 'Enregistrer la photo' }).click();
        await expect(notice(page)).toHaveText('Photo enregistrée');
        await expect(photo.locator('img')).toHaveCount(1);

        // The team page follows at once, both ways.
        const card = page.getByRole('listitem').filter({ hasText: `Camille ${volunteer.lastName}` });
        await section(page, 'Mes mandats').getByRole('button', { name: /^Donner mon accord/ }).click();
        await expect(notice(page)).toContainText('Accord enregistré');
        await page.goto('/association/equipe');
        await expect(card.locator('img')).toHaveCount(1);
        await page.goto('/mon-compte');
        await section(page, 'Mes mandats').getByRole('button', { name: /^Retirer mon accord/ }).click();
        await expect(notice(page)).toContainText('Accord retiré');
        await page.goto('/association/equipe');
        await expect(title(page)).toBeVisible();
        await expect(card).toHaveCount(0);

        await page.goto('/mon-compte');
        await photo.getByRole('button', { name: 'Retirer la photo' }).click();
        await expect(notice(page)).toHaveText('Photo retirée');
        await expect(photo.locator('img')).toHaveCount(0);
      });
    });
  }

  test('signs out of every browser at once', async ({ page, browser, baseURL }) => {
    await signInAs(page, volunteer.address);
    const elsewhere = await browser.newContext({ baseURL });
    const other = await elsewhere.newPage();
    await askForLink(other, volunteer.address);
    await other.goto(await signInLink(volunteer.address, 2));
    await other.getByRole('button', { name: 'Me connecter' }).click();
    await other.waitForURL(/\/admin/);

    await page.goto('/mon-compte');
    await page.getByRole('button', { name: 'Me déconnecter partout' }).click();
    await expect(page).toHaveURL(/\/connexion$/);
    expect(await page.context().cookies()).toEqual([]);
    await other.goto('/mon-compte');
    await expect(other).toHaveURL(/\/connexion$/);
    await elsewhere.close();
  });

  test.describe('for an administrator', () => {
    test.use({ storageState: SESSIONS.admin });

    test('the photo of an account is replaced and removed', async ({ page }) => {
      await page.goto(`/admin/comptes/${volunteer.accountId}`);
      await page.getByLabel('Choisir une photo').setInputFiles('e2e/fixtures/photo.jpg');
      await page.getByRole('button', { name: 'Enregistrer la photo' }).click();
      await expect(notice(page)).toHaveText('Photo enregistrée');
      await page.getByRole('button', { name: 'Retirer la photo' }).click();
      await expect(notice(page)).toHaveText('Photo retirée');
      await expect(page.getByLabel('Choisir une photo')).toBeVisible();
    });
  });
});

test('« Mon compte » asks to sign in', async ({ page }) => {
  await page.goto('/mon-compte');
  await expect(page).toHaveURL(/\/connexion$/);
});
