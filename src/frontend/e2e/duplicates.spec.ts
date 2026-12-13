import { randomUUID } from 'node:crypto';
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
  async function namesakes(): Promise<{ group: Group; lastName: string; ids: string[] }> {
    const lastName = `Homonyme${randomUUID().slice(0, 6)}`;
    const ids: string[] = [];
    for (const email of [null, `${randomUUID().slice(0, 8)}@example.org`]) {
      const created = await admin.post('/api/guardians', { data: { firstName: 'Charlie', lastName, email } });
      expect(created.status()).toBe(201);
      ids.push(((await created.json()) as { id: string }).id);
    }
    people.push(...ids);
    expect((await admin.post('/api/duplicates/detect', { data: {} })).ok()).toBe(true);
    const { items } = (await (await admin.get('/api/duplicates?pageSize=100')).json()) as { items: Group[] };
    const group = items.find(({ guardianIds }) => ids.every((id) => guardianIds.includes(id)));
    if (!group) throw new Error('The namesakes were not found');
    return { group, lastName, ids };
  }

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('the bureau keeps the record it chooses, and merges', async ({ page }) => {
        const { group, ids } = await namesakes();
        await page.goto(`/admin/doublons/${group.id}`);
        await expect(title(page)).toHaveText('Doublon');
        await expect(page.getByText('Proposée à garder')).toBeVisible();

        // The record proposed has the address; keep the other one.
        await page.locator(`#garder-${ids[0]}`).check();
        await page.getByRole('button', { name: 'Fusionner', exact: true }).click();
        await expect(notice(page)).toContainText('Fiches fusionnées');
        await expect(page.getByText('Fusionné', { exact: true })).toBeVisible();

        expect((await admin.get(`/api/guardians/${ids[0]}`)).status()).toBe(200);
        expect((await admin.get(`/api/guardians/${ids[1]}`)).status()).toBe(404);
      });
    });
  }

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
