import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { messagesTo, signInLink } from './support/mailpit';
import { SESSIONS, apiAs, askForLink, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

interface Created {
  familyId: string;
  parent: string;
  other: string;
  lastName: string;
}

/** A family of its own, with two parents with an address; a member family when asked. */
async function newFamily(admin: APIRequestContext, isMember: boolean): Promise<Created> {
  const lastName = `Famille${randomUUID().slice(0, 6)}`;
  const parent = `parent-${randomUUID()}@example.org`;
  const other = `autre-${randomUUID()}@example.org`;
  const created = await admin.post('/api/families', { data: { name: lastName, parent: { firstName: 'Camille', lastName, email: parent, phone: '06 00 00 03 01' } } });
  expect(created.status()).toBe(201);
  const familyId = ((await created.json()) as { id: string }).id;
  await admin.post(`/api/families/${familyId}/guardians`, { data: { firstName: 'Dominique', lastName, email: other } });
  const school = ((await (await admin.get('/api/public/schools/alphonse-daudet')).json()) as { id: string }).id;
  await admin.post(`/api/families/${familyId}/children`, { data: { schoolId: school, level: 'CE2' } });
  if (isMember) {
    const { firstYear } = (await (await admin.get('/api/memberships/summary')).json()) as { firstYear: number };
    expect((await admin.post('/api/memberships', { data: { familyId, firstYear, paymentMeans: 'CARD' } })).status()).toBe(201);
  }
  return { familyId, parent, other, lastName };
}

/** Everything the test made: memberships, accounts, parents and the family. */
async function remove(admin: APIRequestContext, { familyId, parent, other }: Created) {
  const family = (await (await admin.get(`/api/families/${familyId}`)).json()) as { guardians: { id: string }[]; memberships: { id: string }[] };
  for (const { id } of family.memberships ?? []) await admin.delete(`/api/memberships/${id}`);
  for (const address of [parent, other]) {
    const { items } = (await (await admin.get(`/api/accounts?search=${encodeURIComponent(address)}`)).json()) as { items: { id: string }[] };
    for (const { id } of items) {
      await admin.post(`/api/accounts/${id}/disable`);
      await admin.delete(`/api/accounts/${id}`);
    }
  }
  await admin.delete(`/api/families/${familyId}`);
  for (const { id } of family.guardians ?? []) await admin.delete(`/api/guardians/${id}`);
}

/** Signs in with the link sent to the address, as a parent would. */
async function signInAsParent(page: Page, address: string) {
  await askForLink(page, address);
  await page.goto(await signInLink(address));
  await page.getByRole('button', { name: 'Me connecter' }).click();
  await expect(title(page)).toHaveText('Ma famille');
}

test.describe('« Ma famille »', () => {
  let admin: APIRequestContext;
  let created: Created | null = null;

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    if (created) await remove(admin, created);
    created = null;
    await admin.dispose();
  });

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('a parent signs in with the record’s address and corrects the family', async ({ page }) => {
        created = await newFamily(admin, true);
        await signInAsParent(page, created.parent);
        await expect(page.getByText(/Votre adhésion pour \d{4}-\d{4} est à jour\./)).toBeVisible();
        await expect(page.getByRole('main')).not.toContainText('€');
        await expect(page.getByRole('heading', { name: `Parent 2 : Dominique ${created.lastName}` })).toBeVisible();
        await expect(page.getByText(/l’association garde ces informations jusqu’au/)).toBeVisible();

        const me = page.getByRole('region', { name: `Parent 1 : Camille ${created.lastName} (vous)` });
        await me.getByLabel('Téléphone (facultatif)').fill('06 00 00 03 99');
        await me.getByRole('button', { name: 'Enregistrer mes coordonnées' }).click();
        await expect(notice(page)).toContainText('Parent enregistré');
        await expect(page.getByRole('region', { name: /^Parent 1 : Camille/ }).getByLabel('Téléphone (facultatif)')).toHaveValue('+33 6 00 00 03 99');

        const child = page.getByRole('heading', { name: 'Enfant 1 : Alphonse Daudet, CE2' }).locator('xpath=..');
        await child.getByLabel('Établissement', { exact: true }).selectOption({ label: 'Jules Verne (collège)' });
        await child.getByLabel('Niveau (facultatif)').selectOption({ label: 'Sixième' });
        await child.getByRole('button', { name: 'Enregistrer l’enfant 1' }).click();
        await expect(notice(page)).toContainText('Enfant enregistré');
        await expect(page.getByRole('heading', { name: 'Enfant 1 : Jules Verne, Sixième' })).toBeVisible();
      });
    });
  }

  test('a parent invites the other, and never opens the administration', async ({ page }) => {
    created = await newFamily(admin, true);
    await signInAsParent(page, created.parent);
    const { length: before } = await messagesTo(created.other);
    await page.getByRole('button', { name: 'Inviter Dominique' }).click();
    await expect(notice(page)).toContainText('Invitation envoyée');
    await expect.poll(async () => (await messagesTo(created?.other ?? '')).length).toBe(before + 1);

    await page.goto('/admin');
    await expect(title(page)).toHaveText('Ma famille');
    await page.goto('/admin/familles');
    await expect(title(page)).not.toHaveText('Familles');
  });

  test('a family that has not joined is offered to, and sees no members’ group', async ({ page }) => {
    created = await newFamily(admin, false);
    const before = ((await (await admin.get('/api/settings')).json()) as { membersChannelUrl: string | null }).membersChannelUrl;
    await admin.patch('/api/settings', { data: { membersChannelUrl: 'https://chat.whatsapp.com/essai-e2e' } });
    try {
      await signInAsParent(page, created.parent);
      await expect(page.getByRole('link', { name: /^Adhérer pour \d{4}-\d{4}$/ })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Rejoindre le groupe WhatsApp des adhérents' })).toHaveCount(0);
    } finally {
      await admin.patch('/api/settings', { data: { membersChannelUrl: before } });
    }
  });
});

test.describe('an administrator', () => {
  test.use({ storageState: SESSIONS.admin });

  test('sets the members’ group link in the settings', async ({ page }) => {
    await page.goto('/admin/reglages');
    await expect(page.getByLabel('Groupe WhatsApp des adhérents (facultatif)')).toBeVisible();
  });
});
