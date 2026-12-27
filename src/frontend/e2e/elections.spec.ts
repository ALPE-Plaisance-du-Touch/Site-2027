import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { SESSIONS, apiAs, expect, test, unfoldMenu } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

/** A school without a list of its own for each run side by side. */
function schoolFor(info: TestInfo, javaScriptEnabled: boolean): string {
  const schools = info.project.name === 'phone' ? ['trois-pommes', 'jacques-prevert'] : ['la-riviere', 'marcel-pagnol'];
  return schools[javaScriptEnabled ? 0 : 1] ?? 'la-riviere';
}

test.describe('elections', () => {
  test.use({ storageState: SESSIONS.bureau });

  let admin: APIRequestContext;
  const lists: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    for (const id of lists.splice(0)) await admin.delete(`/api/elections/${id}`);
    await admin.dispose();
  });

  for (const javaScriptEnabled of [true, false]) {
    test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
      test.use({ javaScriptEnabled });

      test('the bureau enters a list and shows its head on the school’s page, and nobody else', async ({ page }, info) => {
        const slug = schoolFor(info, javaScriptEnabled);
        const school = (await (await admin.get(`/api/public/schools/${slug}`)).json()) as { id: string; shortName: string };
        // What a failed run left behind goes first.
        const { items } = (await (await admin.get('/api/elections')).json()) as { items: { id: string; school: { id: string } }[] };
        for (const left of items.filter(({ school: { id } }) => id === school.id)) await admin.delete(`/api/elections/${left.id}`);
        const lastName = `Liste${randomUUID().slice(0, 6)}`;

        await page.goto('/admin/elections');
        await page.getByLabel('Établissement').selectOption(school.id);
        await page.getByRole('button', { name: 'Créer la liste' }).click();
        await expect(title(page)).toContainText(school.shortName);
        await expect(notice(page)).toContainText('Liste créée');
        lists.push(decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? ''));

        const add = page.getByRole('heading', { name: 'Ajouter un candidat' }).locator('xpath=following-sibling::form[1]');
        await add.getByLabel('Prénom').fill('Camille');
        await add.getByLabel('Nom', { exact: true }).fill(lastName);
        await add.getByLabel('Rôle').selectOption({ label: 'Tête de liste' });
        await add.getByRole('button', { name: 'Ajouter le candidat' }).click();
        // The candidate itself, not the notice: the second one would find the first's in the address.
        await expect(page.getByRole('heading', { name: new RegExp(`^1\. Camille ${lastName}`) })).toBeVisible();

        const second = page.getByRole('heading', { name: 'Ajouter un candidat' }).locator('xpath=following-sibling::form[1]');
        await second.getByLabel('Prénom').fill('Lou');
        await second.getByLabel('Nom', { exact: true }).fill(lastName);
        await second.getByRole('button', { name: 'Ajouter le candidat' }).click();
        await expect(page.getByRole('heading', { name: new RegExp(`^2\. Lou ${lastName}`) })).toBeVisible();

        await page.getByLabel('Ce que montre la page de l’établissement').selectOption({ label: 'La tête de liste' });
        await page.getByLabel('Format des noms').selectOption({ label: 'Prénom et initiale : Camille M.' });
        await page.getByRole('button', { name: 'Enregistrer la publication' }).click();
        await expect(notice(page)).toContainText('Liste enregistrée');

        await page.goto(`/etablissements/${slug}`);
        const representatives = page.getByRole('region', { name: 'Vos représentants ALPE' });
        await expect(representatives.getByRole('listitem')).toHaveText([`Camille ${lastName.charAt(0)}., tête de liste`]);
        await expect(page.getByRole('main')).not.toContainText(lastName);

        // Opened again without the notice of the first save in its address.
        await page.goto(`/admin/elections/${lists.at(-1)}`);
        await page.getByLabel('Ce que montre la page de l’établissement').selectOption({ label: 'Personne' });
        await page.getByRole('button', { name: 'Enregistrer la publication' }).click();
        await expect(notice(page)).toContainText('Liste enregistrée');
        await page.goto(`/etablissements/${slug}`);
        await expect(page.getByRole('region', { name: 'Vos représentants ALPE' })).toHaveCount(0);
      });
    });
  }

  test('a candidate whose family has not paid is to remind', async ({ page }) => {
    await page.goto('/admin/elections/demo-liste-daudet');
    const sam = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /Sam Bernard/ }) });
    await expect(sam.getByText('À relancer', { exact: true })).toBeVisible();
    await page.goto('/admin/relances');
    await expect(page.getByRole('table', { name: 'Candidats dont la famille n’a pas cotisé cette année' }).getByText('Sam Bernard')).toBeVisible();
  });
});

test.describe('a head of list', () => {
  test.use({ storageState: SESSIONS['tete-de-liste'] });

  test('opens its own list and the messages about its school, and nothing else', async ({ page }) => {
    await page.goto('/admin');
    await unfoldMenu(page);
    // Folded sections included.
    const menu = page.getByRole('navigation', { name: 'Administration' }).filter({ visible: true });
    await expect(menu.getByRole('listitem', { includeHidden: true })).toHaveText(['Messages', 'Élections']);

    await page.goto('/admin/elections');
    await expect(page.getByRole('list', { name: /^Listes / }).getByRole('listitem')).toHaveCount(1);
    await page.getByRole('link', { name: 'Alphonse Daudet' }).click();
    await expect(title(page)).toContainText('Alphonse Daudet');
    await expect(page.getByLabel('Personne de la gestion')).toHaveCount(0);
    // Only the bureau names a head of list.
    await expect(page.locator('#candidat-nouveau-role option')).toHaveText(['Candidat']);

    await page.goto('/admin/elections/demo-liste-verne');
    await expect(title(page)).not.toContainText('Jules Verne');

    await page.goto('/admin/messages');
    await expect(title(page)).toHaveText('Messages de contact');
    await page.goto('/admin/familles');
    await expect(title(page)).not.toHaveText('Familles');
  });
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('cannot open the elections', async ({ page }) => {
    await page.goto('/admin/elections');
    await expect(title(page)).not.toHaveText(/^Élections/);
  });
});
