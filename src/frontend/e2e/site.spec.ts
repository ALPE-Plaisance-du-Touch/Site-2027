import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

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
      ['Connexion', '/connexion'],
    ] as const) {
      await expect(footer(page).getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
    }
    // A network of the demonstration settings.
    const networks = footer(page).getByRole('navigation', { name: 'Nous suivre' });
    await expect(networks.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', /facebook\.com/);
  });

  test('shows an address no page answers as « Page introuvable », with a 404', async ({ page }) => {
    const response = await page.goto('/une-adresse-qui-n-existe-pas');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable');
    await expect(header(page).getByRole('link', { name: /retour à l’accueil/ })).toBeVisible();
    await expect(footer(page)).toBeVisible();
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
