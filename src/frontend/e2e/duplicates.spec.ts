import { randomInt, randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

interface Group {
  id: string;
  guardianIds: string[];
}

test.describe('duplicates', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;
  const people: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    for (const id of people.splice(0)) await admin.delete(`/api/guardians/${id}`);
    await admin.dispose();
  });

  /** Two records of one name, never linked otherwise: a group to decide. */
  async function namesakes(): Promise<{ group: Group; lastName: string; ids: string[]; email: string }> {
    const lastName = `Homonyme${randomUUID().slice(0, 6)}`;
    const ids: string[] = [];
    const email = `${randomUUID().slice(0, 8)}@example.org`;
    for (const each of [null, email]) {
      const created = await admin.post('/api/guardians', { data: { firstName: 'Charlie', lastName, email: each } });
      expect(created.status()).toBe(201);
      ids.push(((await created.json()) as { id: string }).id);
    }
    people.push(...ids);
    expect((await admin.post('/api/duplicates/detect', { data: {} })).ok()).toBe(true);
    const { items } = (await (await admin.get('/api/duplicates?pageSize=100')).json()) as { items: Group[] };
    const group = items.find(({ guardianIds }) => ids.every((id) => guardianIds.includes(id)));
    if (!group) throw new Error('The namesakes were not found');
    return { group, lastName, ids, email };
  }

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('the bureau reads the final record, corrects it, and merges', async ({ page }) => {
        const { group, ids, email, lastName } = await namesakes();
        await page.goto(`/admin/doublons/${group.id}`);
        await expect(title(page)).toHaveText('Doublon');
        await expect(page.getByText('Proposée à garder')).toBeVisible();

        // The record proposed has the address; keep the other one.
        await page.locator(`#garder-${ids[0]}`).check();
        await page.getByRole('button', { name: 'Voir la fiche finale' }).click();
        await expect(title(page)).toHaveText('Fiche finale');
        await expect(page.getByLabel('Prénom')).toHaveValue('Charlie');
        // Taken from the record that goes.
        await expect(page.getByLabel('Adresse e-mail')).toHaveValue(email);

        // A wrong value is explained, and what was typed stays.
        await page.getByLabel('Prénom').fill('Charline');
        await page.getByLabel('Téléphone').fill('abc');
        await page.getByRole('button', { name: 'Fusionner les fiches' }).click();
        await expect(page.getByText('Ce numéro n’est pas valide.')).toBeVisible();
        await expect(page.getByLabel('Prénom')).toHaveValue('Charline');
        // Of its own: one number for two tests, and the detection of one would merge the other's.
        await page.getByLabel('Téléphone').fill(`06${randomInt(1e7, 1e8)}`);
        await page.getByRole('button', { name: 'Fusionner les fiches' }).click();
        await expect(notice(page)).toContainText('Fiches fusionnées');
        await expect(page.getByText('Fusionné', { exact: true })).toBeVisible();

        const kept = await admin.get(`/api/guardians/${ids[0]}`);
        expect(await kept.json()).toMatchObject({ firstName: 'Charline', lastName, email });
        expect((await admin.get(`/api/guardians/${ids[1]}`)).status()).toBe(404);
      });
    });
  }

  test('offers the values that differ, and shows the final record again when one changed', async ({ page }) => {
    const { group, ids } = await namesakes();
    const other = `${randomUUID().slice(0, 8)}@example.org`;
    expect((await admin.patch(`/api/guardians/${ids[0]}`, { data: { email: other } })).ok()).toBe(true);
    await page.goto(`/admin/doublons/${group.id}/fusion?garder=${ids[1]}`);
    await page.getByRole('button', { name: `Utiliser ${other}` }).click();
    await expect(page.getByLabel('Adresse e-mail')).toHaveValue(other);

    // Someone corrects a record meanwhile: nothing is merged on what is no longer true. Not its name:
    // the records would no longer be a group.
    const corrected = `${randomUUID().slice(0, 8)}@example.org`;
    expect((await admin.patch(`/api/guardians/${ids[1]}`, { data: { email: corrected } })).ok()).toBe(true);
    await page.getByRole('button', { name: 'Fusionner les fiches' }).click();
    await expect(page.getByRole('main').getByText('Une de ces fiches vient de changer')).toBeVisible();
    await expect(page.getByLabel('Adresse e-mail')).toHaveValue(corrected);
    expect((await admin.get(`/api/guardians/${ids[0]}`)).status()).toBe(200);
  });

  test('two families become one, under the name typed', async ({ page }) => {
    const lastName = `Foyer${randomUUID().slice(0, 6)}`;
    const families: string[] = [];
    for (const [name, otherSchool] of [[lastName, 'Collège A'], [`${lastName}-Roux`, 'Lycée B']]) {
      const created = await admin.post('/api/families', { data: { name, notes: `Note ${otherSchool}`, parent: { firstName: 'Charlie', lastName } } });
      expect(created.status()).toBe(201);
      const family = (await created.json()) as { id: string; guardians: { id: string }[] };
      families.push(family.id);
      people.push(...family.guardians.map(({ id }) => id));
      expect((await admin.post(`/api/families/${family.id}/children`, { data: { otherSchool } })).status()).toBe(201);
    }
    try {
      expect((await admin.post('/api/duplicates/detect', { data: {} })).ok()).toBe(true);
      const { items } = (await (await admin.get('/api/duplicates?pageSize=100')).json()) as { items: Group[] };
      const group = items.find(({ guardianIds }) => people.every((id) => guardianIds.includes(id)));
      await page.goto(`/admin/doublons/${group?.id}/fusion`);

      const gathered = page.getByRole('region', { name: 'Réuni sur cette fiche' });
      await expect(gathered).toContainText('Collège A');
      await expect(gathered).toContainText('Lycée B');
      await expect(page.getByLabel('Notes internes')).toHaveValue(/Note Collège A[^]*Note Lycée B|Note Lycée B[^]*Note Collège A/);
      await page.getByRole('button', { name: `Utiliser ${lastName}-Roux` }).click();
      await expect(page.getByLabel('Nom du foyer')).toHaveValue(`${lastName}-Roux`);
      await page.getByRole('button', { name: 'Fusionner les fiches' }).click();
      await expect(notice(page)).toContainText('Fiches fusionnées');

      const found = (await (await admin.get(`/api/families?search=${lastName}`)).json()) as { items: { name: string; children: number }[] };
      expect(found.items).toMatchObject([{ name: `${lastName}-Roux`, children: 2 }]);
    } finally {
      for (const id of families) await admin.delete(`/api/families/${id}`);
    }
  });

  test('« Ne pas fusionner » sets a group aside', async ({ page }) => {
    const { group } = await namesakes();
    await page.goto(`/admin/doublons/${group.id}`);
    await page.getByRole('button', { name: 'Ne pas fusionner' }).click();
    await expect(notice(page)).toContainText('Doublon écarté');
    await page.goto('/admin/doublons?vue=ecartes');
    await expect(page.locator(`a[href="/admin/doublons/${group.id}"]`)).toBeVisible();
  });
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the duplicates', async ({ page }) => {
    await page.goto('/admin/doublons');
    await expect(title(page)).not.toHaveText('Doublons');
  });
});
