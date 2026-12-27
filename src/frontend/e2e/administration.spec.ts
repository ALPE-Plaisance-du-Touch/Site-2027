import type { Page } from '@playwright/test';
import { SESSIONS, expect, test, unfoldMenu, uniqueAddress } from './support/test';

const ADMIN_SCREENS = ['/admin/comptes', '/admin/jetons/nouveau', '/admin/journal'];

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Follows a link and waits for its page: the previous one may have fields of the same name. */
async function follow(page: Page, name: string, expectedTitle: string | RegExp): Promise<void> {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(title(page)).toHaveText(expectedTitle);
}

test('a visitor is sent to the sign-in page', async ({ page }) => {
  for (const path of ['/admin', ...ADMIN_SCREENS]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/connexion$/);
  }
});

test.describe('a reader', () => {
  test.use({ storageState: SESSIONS.lecteur });

  test('has no access to the administration', async ({ page }) => {
    for (const path of ['/admin', ...ADMIN_SCREENS]) {
      await page.goto(path);
      await expect(title(page)).toHaveText('Votre compte n’a pas accès à l’administration');
    }
  });
});

test.describe('the menu', () => {
  test.use({ storageState: SESSIONS.admin });

  test('files the management under memberships, delegates and the association', async ({ page }) => {
    const menu = page.getByRole('navigation', { name: 'Administration' }).filter({ visible: true });
    const sections = {
      Adhésions: ['Adhésions de l’année', 'Familles', 'Modifications proposées', 'Doublons', 'Relances', 'HelloAsso'],
      Délégués: ['Élections'],
      Association: ['Équipe et mandats', 'Années scolaires', 'Présences', 'Archive annuelle'],
    };
    await page.goto('/admin');
    await unfoldMenu(page);
    await expect(menu.getByRole('heading')).toHaveText([/Contenu/, /Adhésions/, /Délégués/, /Association/, /Technique/]);
    for (const [name, screens] of Object.entries(sections)) {
      await menu.getByText(name, { exact: true }).click();
      await expect(menu.getByRole('listitem')).toHaveText(screens);
    }
  });

  test('unfolds the section of the current page only', async ({ page }) => {
    const menu = page.getByRole('navigation', { name: 'Administration' }).filter({ visible: true });
    const pages = menu.getByRole('link', { name: 'Pages', exact: true });
    const mandates = menu.getByRole('link', { name: 'Équipe et mandats' });
    const accounts = menu.getByRole('link', { name: 'Comptes' });

    await page.goto('/admin/mandats');
    await unfoldMenu(page);
    await expect(mandates).toHaveAttribute('aria-current', 'page');
    await expect(pages).toHaveCount(0);
    await expect(accounts).toHaveCount(0);

    // Opening one folds the other.
    await menu.getByText('Contenu', { exact: true }).click();
    await expect(mandates).toHaveCount(0);
    // Nothing in the menu is a text to edit: the browser puts no text cursor in it.
    const cursorInMenu = () =>
      page.evaluate(() => Boolean(getSelection()?.anchorNode?.parentElement?.closest('header')));
    expect(await cursorInMenu()).toBe(false);
    await pages.click();
    await expect(title(page)).toHaveText('Pages');
    await unfoldMenu(page);
    await expect(pages).toHaveAttribute('aria-current', 'page');
    await expect(mandates).toHaveCount(0);

    // A section opened, then left through a link of the page: the current one unfolds again.
    await menu.getByText('Technique', { exact: true }).click();
    await expect(accounts).toBeVisible();
    await unfoldMenu(page);
    await page.getByRole('link', { name: 'Nouvelle page' }).click();
    await expect(page).toHaveURL(/\/admin\/pages\/nouvelle$/);
    await unfoldMenu(page);
    await expect(pages).toBeVisible();
    await expect(accounts).toHaveCount(0);

    // Just above a link, the browser would put it in the text of the link.
    const home = await menu.getByRole('link', { name: 'Administration', exact: true }).boundingBox();
    await page.mouse.click((home?.x ?? 0) + 90, (home?.y ?? 0) - 8);
    expect(await cursorInMenu()).toBe(false);
  });
});

test.describe('an editor', () => {
  test.use({ storageState: SESSIONS.editeur });

  test('neither sees nor opens the technical screens', async ({ page }) => {
    await page.goto('/admin');
    await unfoldMenu(page);
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Comptes' })).toHaveCount(0);

    for (const path of ADMIN_SCREENS) {
      await page.goto(path);
      await expect(title(page)).toHaveText('Accès refusé');
    }
  });
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`the note on proposed changes ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
    test.use({ storageState: SESSIONS.bureau, javaScriptEnabled });

    test('is open at first, then folded once read', async ({ page }) => {
      await page.goto('/admin/modifications');
      const note = page.getByRole('region', { name: 'Pourquoi une validation ?' });
      const text = note.getByText('le site compare les informations saisies');
      await expect(text).toBeVisible();
      if (!javaScriptEnabled) {
        await expect(note.getByRole('button')).toHaveCount(0);
        return;
      }
      const bubble = note.getByRole('button', { name: 'Pourquoi une validation ?' });
      await note.getByRole('button', { name: 'J’ai compris' }).click();
      await expect(text).toBeHidden();
      await expect(bubble).toBeFocused();

      await page.reload();
      await expect(bubble).toHaveAttribute('aria-expanded', 'false');
      await expect(text).toBeHidden();
      await bubble.click();
      await expect(text).toBeVisible();
      await bubble.click();
      await expect(text).toBeHidden();
    });
  });
}

test.describe('the dashboard of an administrator', () => {
  test.use({ storageState: SESSIONS.admin });

  test('puts the messages, then the content, before the memberships', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Messages de contact',
      'Brouillons en cours',
      'Prochains événements',
      /^Adhésions/,
    ]);
  });
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`an administrator ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
    test.use({ storageState: SESSIONS.admin, javaScriptEnabled });

    test('manages an account from creation to deletion', async ({ page }) => {
      const address = uniqueAddress();
      await page.goto('/admin');
      await unfoldMenu(page);
      const menu = page.getByRole('navigation').filter({ visible: true });
      // The dashboard belongs to no section: all are folded.
      await expect(menu.getByRole('listitem')).toHaveCount(0);
      await menu.getByText('Technique', { exact: true }).click();
      await menu.getByRole('link', { name: 'Comptes' }).click();
      await follow(page, 'Nouveau compte', 'Nouveau compte');

      // Nothing is chosen in advance, and what was typed survives a refusal.
      await expect(page.getByLabel('Rôle')).toHaveValue('');
      await page.getByLabel('Nom').fill('Camille Essai');
      await page.getByLabel('Adresse e-mail').fill('admin@example.org');
      await press(page, 'Créer le compte');
      await expect(page.getByText('Choisissez un rôle.')).toBeVisible();
      await page.getByLabel('Rôle').selectOption('Éditeur');
      await press(page, 'Créer le compte');
      await expect(page.getByText('Un autre compte utilise déjà cette adresse.')).toBeVisible();
      await expect(page.getByLabel('Nom')).toHaveValue('Camille Essai');
      await expect(page.getByLabel('Rôle')).toHaveValue('EDITOR');

      await page.getByLabel('Adresse e-mail').fill(address);
      await press(page, 'Créer le compte');
      await expect(notice(page)).toHaveText('Compte créé');
      await page.getByLabel('Rôle').selectOption('Lecteur');
      await press(page, 'Enregistrer');
      await expect(notice(page)).toHaveText('Compte enregistré');

      await page.goto(`/admin/comptes?recherche=${address}`);
      await expect(page.getByRole('row', { name: address })).toContainText('Lecteur');
      await follow(page, 'Camille Essai', 'Camille Essai');

      await follow(page, 'Désactiver le compte', /^Désactiver/);
      await press(page, 'Désactiver');
      await expect(notice(page)).toHaveText('Compte désactivé');
      await press(page, 'Réactiver le compte');
      await expect(notice(page)).toHaveText('Compte réactivé');
      const record = new URL(page.url()).pathname;
      await follow(page, 'Désactiver le compte', /^Désactiver/);
      await press(page, 'Désactiver');
      await follow(page, 'Supprimer le compte', /^Supprimer/);
      await press(page, 'Supprimer définitivement');
      await expect(notice(page)).toHaveText('Compte supprimé');
      await page.goto(record);
      await expect(title(page)).toHaveText('Page introuvable');
    });

    test('creates a token, sees it once and revokes it', async ({ page, playwright, baseURL }) => {
      const label = uniqueAddress().slice(0, 20);
      const program = await playwright.request.newContext({
        baseURL,
        // Without the session of the test: a program has none.
        storageState: { cookies: [], origins: [] },
      });
      const readLog = async (token: string) => {
        const headers = { authorization: `Bearer ${token}` };
        return (await program.get('/api/audit-log', { headers })).status();
      };

      await page.goto('/admin/jetons/nouveau');
      await press(page, 'Créer le jeton');
      await expect(page.getByText('Choisissez au moins une autorisation.')).toBeVisible();
      await page.getByLabel('Nom du jeton').fill(label);
      await page.getByLabel('Lire le journal d’audit').check();
      await page.getByLabel('Durée').selectOption('7 jours');
      await press(page, 'Créer le jeton');

      const field = page.getByLabel('Jeton créé');
      await expect(field).toHaveValue(/^alpe_[\w-]{43}$/);
      const token = await field.inputValue();
      await expect(page.getByRole('button', { name: 'Copier' })).toHaveCount(
        javaScriptEnabled ? 1 : 0,
      );
      expect(page.url()).not.toContain(token);
      expect(await readLog(token)).toBe(200);

      await page.goto('/admin/jetons/nouveau');
      expect(await page.content()).not.toContain(token);
      await follow(page, '← Jetons d’API', 'Jetons d’API');
      const row = page.getByRole('row', { name: label });
      await expect(row).toContainText(token.slice(0, 13));
      expect(await page.content()).not.toContain(token);

      await row.getByRole('link', { name: /Révoquer/ }).click();
      await press(page, 'Révoquer définitivement');
      await expect(notice(page)).toHaveText('Jeton révoqué');
      await expect(row).toContainText('Révoqué');
      expect(await readLog(token)).toBe(401);
      await program.dispose();
    });
  });
}

test.describe('the only administrator', () => {
  test.use({ storageState: SESSIONS.admin });

  test('cannot be disabled or demoted', async ({ page }) => {
    await page.goto('/admin/comptes?role=ADMIN&etat=active');
    await expect(page.getByRole('row')).toHaveCount(2);
    await follow(page, 'Camille Démo', 'Camille Démo');

    await page.getByLabel('Rôle').selectOption('Éditeur');
    await press(page, 'Enregistrer');
    await expect(page.getByLabel('Rôle')).toHaveAccessibleDescription(/dernier admin technique/);
    await follow(page, 'Désactiver le compte', /^Désactiver/);
    await press(page, 'Désactiver');
    await expect(notice(page)).toContainText('c’est le dernier admin technique actif');
    await expect(page.getByRole('link', { name: 'Désactiver le compte' })).toBeVisible();
  });

  test('finds each action in the log, with its author', async ({ page, newAccount }) => {
    const address = await newAccount('READER');
    await page.goto(`/admin/comptes?recherche=${address}`);
    await follow(page, 'Essai', 'Essai');
    await page.getByLabel('Rôle').selectOption('Éditeur');
    await press(page, 'Enregistrer');
    await expect(notice(page)).toHaveText('Compte enregistré');

    const record = new URL(page.url()).pathname;
    await page.goto('/admin/journal?action=UPDATE&objet=ACCOUNT');
    const line = page.getByRole('row').filter({ has: page.locator(`a[href="${record}"]`) });
    await expect(line).toContainText('Camille Démo');
    await expect(line).toContainText('rôle changé (Lecteur → Éditeur)');
    await line.getByText('Champs modifiés (1)').click();
    await expect(line.getByRole('listitem')).toHaveText('Rôle : de « Lecteur » à « Éditeur »');
  });
});
