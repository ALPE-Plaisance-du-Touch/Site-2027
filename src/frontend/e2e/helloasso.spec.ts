import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

// A year of its own, far off: what the notifications create stays out of the demonstration's years.
const FAR_YEAR = 2095;
const SLUG = 'essai-helloasso-e2e';

/** The year whose campaign the test orders belong to; kept between runs, its memberships with it. */
async function campaignYear(admin: APIRequestContext): Promise<void> {
  const { items } = (await (await admin.get('/api/school-years?pageSize=100')).json()) as { items: { firstYear: number }[] };
  if (items.some(({ firstYear }) => firstYear === FAR_YEAR)) return;
  const created = await admin.post('/api/school-years', { data: { firstYear: FAR_YEAR, helloAssoFormSlug: SLUG } });
  expect(created.status()).toBe(201);
}

/** An order as HelloAsso sends it, for a parent typed with a phone and a last name. */
function order(phone: string, lastName: string) {
  return {
    eventType: 'Order',
    data: {
      id: Date.now(),
      date: new Date().toISOString(),
      formSlug: SLUG,
      payer: { email: `${randomUUID().slice(0, 8)}@example.org` },
      items: [
        {
          id: `e2e-${randomUUID()}`,
          name: 'Adhésion famille',
          type: 'Membership',
          state: 'Processed',
          amount: 1500,
          user: { firstName: 'Camille', lastName },
          customFields: [{ name: 'Numéro de téléphone (pour les groupes WhatsApp)', answer: phone }],
        },
      ],
    },
  };
}

// One notification address for the whole site: the tests that use or replace it run one at a time.
test.describe.configure({ mode: 'serial' });

test.describe('HelloAsso', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    await admin.dispose();
  });

  test('a difference brought by an order found by its phone waits, then is accepted', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The notification address is shared: one project only');
    await campaignYear(admin);
    const phone = `06 00 ${String(Math.floor(Math.random() * 1e6)).padStart(6, '0').replace(/(\d{2})(\d{2})(\d{2})/, '$1 $2 $3')}`;
    const known = `Ancien${randomUUID().slice(0, 6)}`;
    const typed = `Nouveau${randomUUID().slice(0, 6)}`;
    const family = await admin.post('/api/families', { data: { name: known, parent: { firstName: 'Camille', lastName: known, phone } } });
    expect(family.ok()).toBe(true);
    const familyId = ((await family.json()) as { id: string }).id;

    const { url } = (await (await admin.post('/api/helloasso/secret')).json()) as { url: string };
    const sent = await admin.post(new URL(url).pathname, { data: order(phone, typed) });
    expect(sent.status()).toBe(200);

    const accept = page.getByRole('button', { name: `Accepter : nom de famille de Camille ${known}` });
    await expect(async () => {
      await page.goto('/admin/modifications');
      await expect(accept).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(page.getByText(`Nom de famille : ${known} → ${typed}`)).toBeVisible();
    await accept.click();
    await expect(notice(page)).toContainText('Modification acceptée');

    await page.goto(`/admin/familles/${familyId}`);
    await expect(page.getByRole('heading', { name: `Parent 1 : Camille ${typed}` })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Adhésions de la famille' }).getByRole('link', { name: `${FAR_YEAR}-${FAR_YEAR + 1}` })).toBeVisible();
  });

  test('a notification in error is shown, and replayed from its record', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The notification address is shared: one project only');
    await campaignYear(admin);
    const broken = order('06 00 00 00 00', 'Illisible') as { data: Record<string, unknown> };
    delete broken.data.date;
    const { url } = (await (await admin.post('/api/helloasso/secret')).json()) as { url: string };
    expect((await admin.post(new URL(url).pathname, { data: broken })).status()).toBe(200);

    await page.goto('/admin/helloasso');
    await page.getByRole('link', { name: 'En erreur', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Rejouer/ }).first()).toBeVisible();
    // The newest first: the one just sent.
    await page.getByRole('table').getByRole('link').first().click();
    await expect(title(page)).toHaveText('Notification HelloAsso : commande');
    await page.getByRole('button', { name: 'Rejouer la notification' }).click();
    await expect(notice(page)).toContainText('Notification traitée à nouveau');
    // Its body still cannot be read.
    await expect(page.getByText(/^Commande illisible/)).toBeVisible();
  });
});

test.describe('the reconciliation', () => {
  test.use({ storageState: SESSIONS.bureau });

  test('says it is not set while the site has no HelloAsso credentials', async ({ page }) => {
    await page.goto('/admin/helloasso');
    const panel = page.getByRole('heading', { name: 'Derniers rapprochements' }).locator('xpath=..');
    await expect(panel.getByText(/^Le rapprochement n’est pas réglé/)).toBeVisible();
  });
});

test.describe('the notification address', () => {
  test.use({ storageState: SESSIONS.admin });

  test('is made by an administrator and shown once', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The notification address is shared: one project only');
    await page.goto('/admin/jetons');
    await page.getByRole('button', { name: /^(Créer|Remplacer) l’adresse$/ }).click();
    await expect(page.getByLabel('Adresse de notification')).toHaveValue(/\/api\/helloasso\/notifications\/[\w-]{20,}$/);
    await page.reload();
    await expect(page.getByLabel('Adresse de notification')).toHaveCount(0);
    await expect(page.getByText(/L’adresse actuelle a été créée le/)).toBeVisible();
  });
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the notifications nor the proposed changes', async ({ page }) => {
    await page.goto('/admin/helloasso');
    await expect(title(page)).not.toHaveText('Notifications HelloAsso');
    await page.goto('/admin/modifications');
    await expect(title(page)).not.toHaveText('Modifications proposées');
  });
});
