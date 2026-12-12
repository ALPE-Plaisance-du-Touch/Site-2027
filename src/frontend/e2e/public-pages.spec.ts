import type { Page } from '@playwright/test';
import { apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const main = (page: Page) => page.getByRole('main');
const breadcrumb = (page: Page) => page.getByRole('navigation', { name: 'Fil d’Ariane' });

async function expectMissing(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(404);
  await expect(title(page)).toHaveText('Page introuvable');
}

test.describe('background pages', () => {
  test('open at their place in the tree, with their breadcrumb', async ({ page }) => {
    await page.goto('/association');
    await expect(title(page)).toHaveText('L’association');
    await expect(main(page).getByRole('heading', { name: 'Qui sommes-nous' })).toBeVisible();
    const section = page.getByRole('navigation', { name: 'Dans cette rubrique' });
    await section.getByRole('link', { name: 'Informations pratiques' }).click();

    await expect(title(page)).toHaveText('Informations pratiques');
    await expect(page).toHaveURL('/association/informations-pratiques');
    await expect(breadcrumb(page).getByRole('link', { name: 'L’association' })).toHaveAttribute('href', '/association');
    await expect(main(page).getByRole('link', { name: 'lien' })).toHaveAttribute('href', 'https://example.org');
  });

  test('of the footer open from the demonstration pages', async ({ page }) => {
    for (const [link, heading] of [
      ['Mentions légales', 'Mentions légales'],
      ['Politique de confidentialité', 'Politique de confidentialité'],
      ['Accessibilité', 'Accessibilité'],
    ] as const) {
      await page.goto('/');
      await page.getByRole('contentinfo').getByRole('link', { name: link, exact: true }).click();
      await expect(title(page)).toHaveText(heading);
    }
  });

  test('give the public 404 when they are not published, or do not exist', async ({ page, playwright, baseURL }) => {
    const admin = await apiAs(playwright, baseURL, 'admin');
    const slug = `brouillon-${Date.now()}`;
    const created = await admin.post('/api/pages', { data: { title: 'Brouillon', slug } });
    expect(created.status()).toBe(201);
    try {
      await expectMissing(page, `/${slug}`);
      await expectMissing(page, '/association/pas-de-page-ici');
      await expectMissing(page, '/Association');
      await expectMissing(page, '/introuvable');
    } finally {
      await admin.delete(`/api/pages/${(await created.json()).id}`);
      await admin.dispose();
    }
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a missing content still shows « Page introuvable », with a 404', async ({ page }) => {
    await expectMissing(page, '/actions/pas-une-action');
    await expect(page.getByRole('contentinfo')).toBeVisible();
  });
});

test.describe('actions', () => {
  test('are listed, and show their figures, page, events, news and contact', async ({ page }) => {
    await page.goto('/actions');
    await expect(title(page)).toHaveText('Nos actions');
    // The forum is a draft: it stays out.
    await expect(main(page)).not.toContainText('Forum des métiers');
    await page.getByRole('link', { name: 'Découvrir l’action : Bourse aux vêtements' }).click();

    await expect(title(page)).toHaveText('Bourse aux vêtements');
    await expect(page.getByRole('region', { name: 'Bourse aux vêtements en chiffres' })).toContainText('éditions par an');
    await expect(page.getByRole('link', { name: 'Contacter la commission' })).toHaveAttribute(
      'href',
      '/contact?action=bourse-aux-vetements',
    );
    await expect(page.getByRole('region', { name: 'Prochains rendez-vous' })).toContainText('Bourse aux vêtements de printemps');
    await expect(page.getByRole('region', { name: 'Dernières actualités' })).toContainText('Une belle bourse d’automne');
    // Its contact addresses stay private.
    await expect(main(page)).not.toContainText('bourse@example.org');
  });

  test('give the public 404 while in draft', async ({ page }) => {
    await expectMissing(page, '/actions/forum-des-metiers');
  });
});

test.describe('schools', () => {
  test('are filtered by level and show their details', async ({ page }) => {
    await page.goto('/etablissements');
    await page.getByRole('navigation', { name: 'Filtrer par niveau' }).getByRole('link', { name: 'Collèges' }).click();
    await expect(page).toHaveURL('/etablissements?type=colleges');
    const list = page.getByRole('list', { name: 'Collèges' });
    await expect(list).toContainText('Jules Verne');
    await expect(list).not.toContainText('Maternelle');

    await list.getByRole('link', { name: /Jules Verne/ }).click();
    await expect(title(page)).toHaveText('Collège Jules Verne');
    await expect(page.getByRole('link', { name: 'Contacter l’association' })).toHaveAttribute(
      'href',
      /^\/contact\?etablissement=/,
    );
  });

  test('give the public 404 when unknown', async ({ page }) => {
    await expectMissing(page, '/etablissements/pas-une-ecole');
  });
});

test.describe('team', () => {
  test('shows a name and a photo only with the consent of the mandate', async ({ page }) => {
    await page.goto('/association/equipe');
    await expect(title(page)).toHaveText('L’équipe');
    const bureau = page.getByRole('region', { name: 'Le bureau' });
    await expect(bureau.getByRole('listitem').filter({ hasText: 'Présidence' })).toContainText('Dominique Démo');
    // The secretary has a photo, but no consent: the function only.
    const secretary = bureau.getByRole('listitem').filter({ hasText: 'Secrétariat' });
    await expect(secretary).toBeVisible();
    await expect(secretary).not.toContainText('Charlie');
    await expect(secretary.locator('img')).toHaveCount(0);
    await expect(main(page)).not.toContainText('Charlie');
    await expect(main(page)).not.toContainText('Eden');

    await expect(page.getByRole('region', { name: 'Le conseil d’administration' })).toContainText('Noa Démo');
  });
});

test.describe('news', () => {
  test('are filtered by action and by school, and an article opens', async ({ page }) => {
    await page.goto('/actualites');
    await expect(title(page)).toHaveText('Actualités');
    await page.getByLabel('Action').selectOption({ label: 'Bourse aux vêtements' });
    await page.getByRole('button', { name: 'Filtrer' }).click();
    await expect(page).toHaveURL(/action=bourse-aux-vetements/);
    await expect(main(page)).toContainText('Une belle bourse d’automne');
    await expect(main(page)).not.toContainText('C’est la rentrée');

    await page.goto('/actualites?etablissement=jules-verne');
    await expect(main(page)).toContainText('Les résultats des élections de parents');
    await expect(main(page)).not.toContainText('Une belle bourse d’automne');

    await page.getByRole('link', { name: 'Lire l’article : Les résultats des élections de parents' }).click();
    await expect(title(page)).toHaveText('Les résultats des élections de parents');
    const categories = page.getByRole('list', { name: 'Catégories' });
    await expect(categories.getByRole('link', { name: 'Jules Verne' })).toHaveAttribute('href', '/actualites?etablissement=jules-verne');
  });

  test('ignore an unknown filter, and give the public 404 for an unknown article', async ({ page }) => {
    await page.goto('/actualites?action=pas-une-action&etablissement=Pas%20Valide');
    await expect(main(page)).toContainText('C’est la rentrée');
    await expectMissing(page, '/actualites/pas-un-article');
  });
});

test.describe('agenda', () => {
  test('lists upcoming then past events by month, and opens an event', async ({ page }) => {
    await page.goto('/agenda');
    await expect(title(page)).toHaveText('Agenda');
    await expect(main(page)).toContainText('Bourse aux vêtements de printemps');
    // Internal events never show.
    await expect(main(page)).not.toContainText('Réunion du bureau');
    await expect(main(page)).not.toContainText('Assemblée générale');
    await expect(page.getByRole('link', { name: 'S’abonner à l’agenda' })).toHaveAttribute('href', '/api/public/agenda.ics');

    await page.getByRole('navigation', { name: 'Période' }).getByRole('link', { name: 'Passés' }).click();
    await expect(page).toHaveURL('/agenda?quand=passes');
    await expect(main(page)).toContainText('Assemblée générale');
    await expect(main(page)).not.toContainText('Préparation des conseils');

    await page.goto('/agenda');
    await page.getByRole('link', { name: 'Bourse aux vêtements de printemps', exact: true }).click();
    await expect(title(page)).toHaveText('Bourse aux vêtements de printemps');
    await expect(main(page)).toContainText('Dépôts complets');
    await expect(main(page)).toContainText('Espace Monestié');
    await expect(page.getByRole('link', { name: 'Ajouter à mon agenda' })).toHaveAttribute(
      'href',
      '/api/public/events/bourse-printemps/ics',
    );
  });

  test('gives the public 404 for an internal event', async ({ page }) => {
    await expectMissing(page, '/agenda/reunion-bureau');
  });

  test('offers its feed and each event as iCalendar, on the site’s origin', async ({ request }) => {
    const feed = await request.get('/api/public/agenda.ics');
    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toBe('text/calendar; charset=utf-8');
    const text = await feed.text();
    expect(text).toContain('SUMMARY:Bourse aux vêtements de printemps');
    expect(text).not.toContain('Réunion du bureau');

    const one = await request.get('/api/public/events/bourse-printemps/ics');
    expect(one.headers()['content-disposition']).toBe('attachment; filename="bourse-printemps.ics"');
  });
});
