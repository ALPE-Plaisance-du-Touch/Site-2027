import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test, unfoldMenu } from './support/test';

const SCREENS = {
  '/admin/etablissements': 'Établissements',
  '/admin/etablissements/nouveau': 'Nouvel établissement',
  '/admin/annees': 'Années scolaires',
  '/admin/annees/nouvelle': 'Nouvelle année scolaire',
  '/admin/comptes': 'Comptes',
} as const;

/**
 * What each demonstration account may open; the others answer « Accès refusé ». The head of list
 * opens none of these, but has screens of its own: `elections.spec.ts`.
 */
const OPENS: Record<Exclude<keyof typeof SESSIONS, 'tete-de-liste'>, (keyof typeof SCREENS)[]> = {
  admin: Object.keys(SCREENS) as (keyof typeof SCREENS)[],
  editeur: ['/admin/etablissements', '/admin/etablissements/nouveau'],
  bureau: ['/admin/annees', '/admin/annees/nouvelle'],
  lecteur: [],
};

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function follow(page: Page, name: string, expectedTitle: string | RegExp): Promise<void> {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(title(page)).toHaveText(expectedTitle);
}

for (const [session, opened] of Object.entries(OPENS) as [keyof typeof OPENS, string[]][]) {
  test.describe(`the ${session} account`, () => {
    test.use({ storageState: SESSIONS[session] });

    test('sees and opens its own screens only', async ({ page }) => {
      await page.goto('/admin');
      if (opened.length === 0) {
        await expect(title(page)).toHaveText('Votre compte n’a pas accès à l’administration');
      } else {
        await unfoldMenu(page);
        const menu = page.getByRole('navigation').filter({ visible: true });
        for (const [path, name] of Object.entries(SCREENS)) {
          if (path.endsWith('/nouveau') || path.endsWith('/nouvelle')) continue;
          // Folded sections included.
          await expect(menu.getByRole('link', { name, exact: true, includeHidden: true })).toHaveCount(
            opened.includes(path) ? 1 : 0,
          );
        }
      }

      for (const [path, name] of Object.entries(SCREENS)) {
        await page.goto(path);
        const expected = opened.includes(path)
          ? name
          : opened.length > 0
            ? 'Accès refusé'
            : 'Votre compte n’a pas accès à l’administration';
        await expect(title(page)).toHaveText(expected);
      }
    });
  });
}

for (const javaScriptEnabled of [true, false]) {
  const how = javaScriptEnabled ? 'with' : 'without';

  test.describe(`an editor ${how} JavaScript`, () => {
    test.use({ storageState: SESSIONS.editeur, javaScriptEnabled });

    test('creates a school, attaches it, then makes it inactive', async ({ page }) => {
      const name = `Essai ${randomUUID().slice(0, 8)}`;
      await page.goto('/admin/etablissements');
      await follow(page, 'Nouvel établissement', 'Nouvel établissement');

      // An address taken by a demonstration school, deduced from the short name.
      await page.getByLabel('Nom court').fill('Jacques Prévert');
      await page.getByLabel('Nom complet').fill(`École élémentaire ${name}`);
      await page.getByLabel('Type').selectOption('Élémentaire');
      await page.getByLabel('Commune').fill('Plaisance du Touch');
      await page.getByLabel('Site web').fill('https://');
      await press(page, 'Créer l’établissement');
      await expect(page.getByLabel('Site web')).toHaveAccessibleDescription(/https:\/\//);
      await page.getByLabel('Site web').fill('https://www.exemple.fr');
      await press(page, 'Créer l’établissement');
      await expect(page.getByLabel('Adresse de la page')).toHaveAccessibleDescription(
        /utilise déjà cette adresse/,
      );
      await expect(page.getByLabel('Adresse de la page')).toHaveValue('jacques-prevert');
      await expect(page.getByLabel('Type')).toHaveValue('ELEMENTARY');

      await page.getByLabel('Nom court').fill(name);
      await page.getByLabel('Adresse de la page').fill('');
      await press(page, 'Créer l’établissement');
      await expect(notice(page)).toHaveText('Établissement créé');
      await expect(page.getByLabel('Adresse de la page')).toHaveValue(
        `essai-${name.slice(6).toLowerCase()}`,
      );

      await page.getByLabel('Établissement de rattachement').selectOption('Jules Verne (collège)');
      await press(page, 'Enregistrer');
      await expect(notice(page)).toHaveText('Établissement enregistré');

      await press(page, 'Rendre inactif');
      await expect(notice(page)).toHaveText('Établissement rendu inactif');
      await page.goto(`/admin/etablissements?recherche=${encodeURIComponent(name)}&etat=inactif`);
      const row = page.getByRole('row', { name });
      await expect(row).toContainText('Jules Verne');
      await expect(row).toContainText('Inactif');

      await follow(page, name, `École élémentaire ${name}`);
      await follow(page, 'Supprimer l’établissement', /^Supprimer/);
      await press(page, 'Supprimer définitivement');
      await expect(notice(page)).toHaveText('Établissement supprimé');
    });
  });

  test.describe(`a member of the bureau ${how} JavaScript`, () => {
    test.use({ storageState: SESSIONS.bureau, javaScriptEnabled });

    test('sets the fee and the campaign of a new year', async ({
      page,
      playwright,
      baseURL,
    }, { project }) => {
      // Far off, and one per run of this test: they run side by side.
      const firstYear = 2090 + (project.name === 'phone' ? 2 : 0) + (javaScriptEnabled ? 1 : 0);
      const label = `${firstYear}-${firstYear + 1}`;
      const api = await apiAs(playwright, baseURL, 'bureau');
      const { items } = await (await api.get('/api/school-years?pageSize=100')).json();
      const left = items.find((year: { firstYear: number }) => year.firstYear === firstYear);
      if (left) await api.delete(`/api/school-years/${left.id}`);
      await api.dispose();

      await page.goto('/admin/annees');
      await follow(page, 'Nouvelle année', 'Nouvelle année scolaire');
      await page.getByLabel('Année de la rentrée').fill(String(firstYear));
      await page.getByLabel('Cotisation d’une famille, en euros').fill('10,50');
      await page.getByLabel('Campagne HelloAsso').fill('Adhésion !');
      await press(page, 'Créer l’année');
      await expect(page.getByLabel('Campagne HelloAsso')).toHaveAccessibleDescription(
        /sans accent/,
      );
      await page
        .getByLabel('Campagne HelloAsso')
        .fill(`https://www.helloasso.com/associations/alpe/adhesions/adhesion-${label}`);
      await press(page, 'Créer l’année');
      await expect(notice(page)).toHaveText('Année scolaire créée');
      await expect(title(page)).toHaveText(`Année ${label}`);
      await expect(page.getByLabel('Cotisation d’une famille, en euros')).toHaveValue('10,50');

      await follow(page, '← Années scolaires', 'Années scolaires');
      const row = page.getByRole('row', { name: label });
      await expect(row).toContainText(/10,50\s€/);
      await expect(row).toContainText(`adhesion-${label}`);
      await expect(row).toContainText('À venir');

      await follow(page, label, `Année ${label}`);
      await follow(page, 'Supprimer l’année', /^Supprimer/);
      await press(page, 'Supprimer définitivement');
      await expect(notice(page)).toHaveText('Année scolaire supprimée');
    });
  });
}

test.describe('a member of the bureau', () => {
  test.use({ storageState: SESSIONS.bureau });

  test('learns why a year with mandates stays', async ({ page }) => {
    await page.goto('/admin/annees');
    // The previous year of the demonstration holds the team of last year.
    const previous = page.getByRole('row').filter({ hasText: 'Précédente' });
    await previous.getByRole('link').click();
    await follow(page, 'Supprimer l’année', /^Supprimer/);
    await press(page, 'Supprimer définitivement');
    await expect(notice(page)).toContainText('des mandats se rattachent à cette année');
    await expect(title(page)).toHaveText(/^Année /);
  });
});

test.describe('an administrator', () => {
  test.use({ storageState: SESSIONS.admin });

  test('follows a change of a school from the log to its record', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const name = `Essai ${randomUUID().slice(0, 8)}`;
    const api = await apiAs(playwright, baseURL, 'admin');
    const created = await api.post('/api/schools', {
      data: {
        shortName: name,
        fullName: `École ${name}`,
        slug: name.toLowerCase().replace(' ', '-'),
        type: 'ELEMENTARY',
        town: 'Plaisance du Touch',
      },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    const record = `/admin/etablissements/${id}`;

    await page.goto(record);
    await page.getByLabel('Type').selectOption('Primaire');
    await press(page, 'Enregistrer');
    await expect(notice(page)).toHaveText('Établissement enregistré');

    await page.goto('/admin/journal?action=UPDATE&objet=SCHOOL');
    const line = page.getByRole('row').filter({ has: page.locator(`a[href="${record}"]`) });
    await expect(line).toContainText(name);
    await line.getByText('Champs modifiés (1)').click();
    await expect(line.getByRole('listitem')).toHaveText('Type : de « Élémentaire » à « Primaire »');
    await line.getByRole('link', { name }).click();
    await expect(title(page)).toHaveText(`École ${name}`);

    expect((await api.delete(`/api/schools/${id}`)).status()).toBe(204);
    await api.dispose();
  });
});

test.describe('an editor with JavaScript', () => {
  test.use({ storageState: SESSIONS.editeur });

  test('gives a school its photo and its additional information', async ({ page, playwright, baseURL }) => {
    const tag = randomUUID().slice(0, 8);
    const api = await apiAs(playwright, baseURL, 'editeur');
    const school = await (
      await api.post('/api/schools', {
        data: { shortName: `Essai ${tag}`, fullName: `École ${tag}`, slug: `essai-${tag}`, type: 'NURSERY', town: 'Plaisance du Touch' },
      })
    ).json();
    try {
      await page.goto(`/admin/etablissements/${school.id}`);
      await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
      await page.getByLabel('Photo').selectOption({ label: 'cour-de-recreation.jpg' });
      await page.getByRole('textbox', { name: 'Informations complémentaires' }).click();
      await page.keyboard.type('Accueil périscolaire dès 7 h 30.');
      await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await expect(page.getByRole('status').getByText('Établissement enregistré')).toBeVisible();
      await expect(page.getByRole('img', { name: 'Une cour d’école vide, sous un ciel bleu' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Informations complémentaires' })).toContainText('Accueil périscolaire');
    } finally {
      await api.delete(`/api/schools/${school.id}`);
      await api.dispose();
    }
  });
});
