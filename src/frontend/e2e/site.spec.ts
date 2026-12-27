import type { Page } from '@playwright/test';
import { SESSIONS, expect, test } from './support/test';

const MENU = ['L’association', 'Les établissements', 'Nos actions', 'Actualités', 'Agenda'];

const header = (page: Page) => page.getByRole('banner');
const footer = (page: Page) => page.getByRole('contentinfo');
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

test.describe('site chrome', () => {
  test('has the menu, the membership button and the footer links', async ({ page }) => {
    await page.goto('/');
    if (isPhone(page)) {
      await header(page).getByText('Menu', { exact: true }).click();
    }
    const menu = header(page).getByRole('navigation', { name: 'Navigation principale' });
    for (const label of MENU) await expect(menu.getByRole('link', { name: label, exact: true })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Adhérer' })).toHaveAttribute('href', '/adhesion');

    for (const [label, href] of [
      ['Contact', '/contact'],
      ['Mentions légales', '/mentions-legales'],
      ['Politique de confidentialité', '/politique-de-confidentialite'],
      ['Accessibilité', '/accessibilite'],
      ['Plan du site', '/plan-du-site'],
      ['Connexion', '/connexion'],
    ] as const) {
      await expect(footer(page).getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
    }
    // A network of the demonstration settings.
    const networks = footer(page).getByRole('navigation', { name: 'Nous suivre' });
    await expect(networks.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', /facebook\.com/);
  });

  test('has a site map: every menu entry, the schools, the actions and the legal pages', async ({ page }) => {
    await page.goto('/plan-du-site');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plan du site');
    const site = page.getByRole('region', { name: 'Le site' });
    for (const label of [...MENU, 'Accueil', 'Adhérer', 'Contact', 'L’équipe']) {
      await expect(site.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
    await expect(site.getByRole('link', { name: /Jules Verne/ })).toHaveAttribute('href', '/etablissements/jules-verne');
    await expect(site.getByRole('link', { name: 'Bourse aux vêtements' })).toHaveAttribute('href', '/actions/bourse-aux-vetements');
    const information = page.getByRole('region', { name: 'Informations' });
    for (const label of ['Mentions légales', 'Accessibilité', 'Mesure d’audience']) {
      await expect(information.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
  });

  test('shows an address no page answers as « Page introuvable », with a 404', async ({ page }) => {
    const response = await page.goto('/une-adresse-qui-n-existe-pas');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable');
    await expect(header(page).getByRole('link', { name: /retour à l’accueil/ })).toBeVisible();
    await expect(footer(page)).toBeVisible();
  });

  test('measures no audience without a Umami website', async ({ page }) => {
    // The tests run without UMAMI_WEBSITE_ID, as locally: no script, no request to /mesure/.
    const measured: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/mesure/')) measured.push(request.url());
    });
    await page.goto('/');
    await expect(page.locator('script[src^="/mesure/"]')).toHaveCount(0);
    expect(measured).toEqual([]);
  });

  test('lets a visitor refuse the audience measurement, then accept it again', async ({ page }) => {
    await page.goto('/mesure-d-audience');
    await expect(page.getByRole('status')).toHaveText('Vos visites sont comptées, sans cookie.');
    await page.getByRole('button', { name: 'Refuser la mesure d’audience' }).click();
    await expect(page.getByRole('status')).toHaveText('Vos visites ne sont pas comptées sur ce navigateur.');
    // What Umami's script reads before counting a visit.
    expect(await page.evaluate(() => localStorage.getItem('umami.disabled'))).toBe('1');
    await page.reload();
    await page.getByRole('button', { name: 'Accepter la mesure d’audience' }).click();
    expect(await page.evaluate(() => localStorage.getItem('umami.disabled'))).toBeNull();
  });
});

test.describe('phone menu', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('unfolds and folds, and every link is reached by the keyboard', async ({ page }) => {
    await page.goto('/');
    const menu = header(page).getByRole('navigation', { name: 'Navigation principale' });
    await expect(menu).toBeHidden();

    const toggle = header(page).getByText('Menu', { exact: true });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    const [association, ...others] = MENU;
    for (const label of [association, 'L’équipe', 'Informations pratiques', ...others, 'Adhérer', 'Contact']) {
      await page.keyboard.press('Tab');
      await expect(menu.getByRole('link', { name: label, exact: true })).toBeFocused();
    }

    await toggle.click();
    await expect(menu).toBeHidden();
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('still unfolds', async ({ page }) => {
      await page.goto('/');
      await header(page).getByText('Menu', { exact: true }).click();
      await expect(header(page).getByRole('link', { name: 'Agenda', exact: true })).toBeVisible();
    });
  });
});

for (const [who, session, label, href] of [
  ['an administrator', 'admin', 'Administration', '/admin'],
  ['a member of the bureau', 'bureau', 'Administration', '/admin'],
  // No screen of the administration would open.
  ['a parent', 'lecteur', 'Mon compte', '/mon-compte'],
] as const) {
  test.describe(`${who}, signed in`, () => {
    test.use({ storageState: SESSIONS[session] });

    test('finds their own way in where « Connexion » was', async ({ page }) => {
      await page.goto('/plan-du-site');
      const map = page.getByRole('region', { name: 'Informations' });
      for (const place of [footer(page), map]) {
        await expect(place.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
        await expect(place.getByRole('link', { name: 'Connexion', exact: true })).toHaveCount(0);
      }
    });
  });
}

test('a closed session shows « Connexion » again', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'better-auth.session_token', value: 'closed', url: baseURL ?? '' }]);
  await page.goto('/');
  await expect(footer(page).getByRole('link', { name: 'Connexion', exact: true })).toHaveAttribute('href', '/connexion');
});
