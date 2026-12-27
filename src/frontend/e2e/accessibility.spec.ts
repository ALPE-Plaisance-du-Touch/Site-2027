import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { signInLink } from './support/mailpit';
import { SESSIONS, apiAs, askForLink, expect, test } from './support/test';

const STANDARD = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

// The narrowest phone to support, and a common screen.
const WIDTHS = [320, 1280];

const PUBLIC_PAGES = [
  '/',
  '/une-adresse-qui-n-existe-pas',
  '/association',
  '/association/informations-pratiques',
  // Holds a document and a recording.
  '/association/statuts',
  '/association/equipe',
  '/actions',
  '/actions/bourse-aux-vetements',
  '/etablissements',
  '/etablissements?type=maternelles',
  '/etablissements/jules-verne',
  // Shows its head of list.
  '/etablissements/alphonse-daudet',
  '/actualites',
  '/actualites?action=bourse-aux-vetements',
  '/actualites/bourse-automne',
  '/agenda',
  '/agenda?quand=passes',
  '/agenda/bourse-printemps',
  '/adhesion',
  '/contact',
  '/contact?action=bourse-aux-vetements&envoye=1',
  '/mesure-d-audience',
  '/plan-du-site',
  '/connexion',
  '/connexion?envoye=1',
  '/connexion?error=INVALID_TOKEN',
  '/connexion?error=invalid_email',
  '/connexion/confirmer?token=x',
  '/trop-de-demandes',
];

const ADMIN_PAGES = [
  '/admin',
  '/admin/acces-refuse',
  '/admin/introuvable',
  '/admin/comptes',
  '/admin/comptes?recherche=personne-de-ce-nom',
  '/admin/comptes?fait=compte-cree',
  '/admin/comptes?erreur=last_administrator',
  '/admin/comptes/nouveau',
  '/admin/jetons',
  '/admin/jetons/nouveau',
  '/admin/journal',
  '/admin/journal?objet=SCHOOL',
  '/admin/etablissements',
  '/admin/etablissements?type=MIDDLE&etat=actif',
  '/admin/etablissements/nouveau',
  '/admin/annees',
  '/admin/annees?erreur=year_in_use',
  '/admin/annees/nouvelle',
  '/admin/mandats',
  '/admin/mandats?fait=mandat-cree',
  '/admin/mandats/nouveau',
  // Filtered to demonstration files: those of tests running beside may vanish from a whole list.
  '/admin/mediatheque?recherche=affiche',
  '/admin/mediatheque?type=sans-texte&recherche=affiche',
  '/admin/mediatheque?recherche=bourse&fichier=demo-media-bourse',
  '/admin/mediatheque?type=documents&recherche=programme&fichier=demo-media-programme&fait=fichier-modifie',
  '/admin/mediatheque?type=audio&recherche=carillon&fichier=demo-media-son',
  '/admin/mediatheque/demo-media-affiche',
  '/admin/mediatheque/demo-media-cour?erreur=media_in_use',
  '/admin/mediatheque/demo-media-programme/supprimer',
  '/admin/pages',
  '/admin/pages?fait=ordre-enregistre',
  '/admin/pages/nouvelle',
  '/admin/actions',
  '/admin/actions/nouvelle',
  '/admin/actualites',
  '/admin/actualites?etat=brouillons&recherche=personne',
  '/admin/actualites/nouvelle',
  '/admin/agenda',
  '/admin/agenda?quand=passes&visibilite=INTERNAL',
  '/admin/agenda/nouveau',
  '/admin/agenda/lieux',
  '/admin/agenda/lieux?fait=lieu-cree',
  '/admin/familles',
  '/admin/familles?recherche=Bernard',
  '/admin/familles/nouvelle',
  '/admin/familles/demo-famille-bernard',
  '/admin/familles/demo-famille-noa',
  '/admin/familles/demo-famille-bernard/supprimer',
  '/admin/adhesions',
  '/admin/adhesions?vue=doubles',
  '/admin/adhesions?vue=autres-etablissements',
  '/admin/adhesions/nouvelle',
  '/admin/adhesions/nouvelle?recherche=Bernard',
  '/admin/adhesions/nouvelle?famille=demo-famille-bernard',
  '/admin/adhesions/demo-famille-bernard-adhesion-2',
  '/admin/adhesions/demo-famille-noa-adhesion-1?fait=reglement-recu',
  '/admin/relances',
  '/admin/helloasso',
  '/admin/helloasso?vue=en-erreur',
  '/admin/helloasso/demo-notification-erreur',
  '/admin/helloasso/demo-notification-traitee?fait=notification-rejouee',
  '/admin/modifications',
  '/admin/doublons',
  '/admin/elections',
  '/admin/presences',
  '/admin/archives',
  '/admin/archives/2000',
  '/admin/elections/demo-liste-daudet',
  '/admin/elections/demo-liste-daudet?fait=liste-modifiee',
  '/admin/doublons?vue=fusionnes',
  '/admin/modifications?vue=acceptees',
  '/admin/reglages',
  '/admin/reglages?fait=reglages-modifies',
  '/admin/redirections',
  '/admin/redirections?recherche=equipe&fait=redirection-creee',
  '/admin/redirections/nouvelle',
  '/admin/messages',
  '/admin/messages?etat=traites&sujet=ASSOCIATION',
  // Demonstration messages: those of tests running beside come and go.
  '/admin/messages?sujet=MEMBERSHIP&message=demo-message-1',
  '/admin/messages/demo-message-2',
  '/admin/messages/demo-message-3?fait=message-traite',
];

/** axe accepts a placeholder as a name, but it disappears as soon as one types. */
async function expectLabels(page: Page): Promise<void> {
  const unlabelled = await page
    .locator('input:not([type=hidden]), select, textarea')
    .evaluateAll((fields) =>
      (fields as HTMLInputElement[])
        .filter(({ labels }) => !labels?.[0]?.innerText.trim())
        .map(({ outerHTML }) => outerHTML),
    );
  expect(unlabelled, 'fields without a visible label').toEqual([]);
}

/**
 * RGAA 10.12: the spacing a visitor may set (line 1.5, paragraphs 2, letters 0.12, words 0.16)
 * makes nothing scroll sideways. Set through the CSSOM, which the security policy allows.
 */
async function overflowWithTextSpacing(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }',
    );
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    return overflow;
  });
}

async function expectAccessible(page: Page): Promise<void> {
  // After a link, Next.js sets the title once the page is shown: axe must not run before.
  await expect(page).not.toHaveTitle('');
  await expectLabels(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `sideways scroll at ${width} px`).toBeLessThanOrEqual(0);
    if (width === WIDTHS[0]) {
      expect(await overflowWithTextSpacing(page), `sideways scroll at ${width} px with wider text spacing`).toBeLessThanOrEqual(0);
    }

    const { violations } = await new AxeBuilder({ page }).withTags(STANDARD).analyze();
    const faults = violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`));
    expect(faults, `faults at ${width} px`).toEqual([]);
  }
}

for (const path of PUBLIC_PAGES) {
  test(`public page ${path}`, async ({ page }) => {
    await page.goto(path);
    await expectAccessible(page);
  });
}

test('the phone menu, unfolded', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await page.getByRole('banner').getByText('Menu', { exact: true }).click();
  const { violations } = await new AxeBuilder({ page }).withTags(STANDARD).analyze();
  expect(violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))).toEqual([]);
});

test.describe('« Mon compte »', () => {
  // With a mandate: every block of the page.
  test.use({ storageState: SESSIONS.bureau });

  test('for a member of the bureau, and a refused form', async ({ page }) => {
    await page.goto('/mon-compte');
    await expect(page.getByRole('heading', { name: 'Ma photo' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Enregistrer la photo' }).click();
    await expect(page.getByText('Choisissez une image.')).toBeVisible();
    await expectAccessible(page);
  });
});

test('« Ma famille », for a parent signed in', async ({ page, playwright, baseURL }) => {
  const admin = await apiAs(playwright, baseURL, 'admin');
  const address = `parent-${randomUUID()}@example.org`;
  const created = await admin.post('/api/families', { data: { name: 'Accessible', parent: { firstName: 'Camille', lastName: 'Accessible', email: address } } });
  const { id: familyId, guardians } = (await created.json()) as { id: string; guardians: { id: string }[] };
  try {
    await askForLink(page, address);
    await page.goto(await signInLink(address));
    await page.getByRole('button', { name: 'Me connecter' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ma famille');
    await expectAccessible(page);
  } finally {
    const { items } = (await (await admin.get(`/api/accounts?search=${encodeURIComponent(address)}`)).json()) as { items: { id: string }[] };
    for (const { id } of items) {
      await admin.post(`/api/accounts/${id}/disable`);
      await admin.delete(`/api/accounts/${id}`);
    }
    await admin.delete(`/api/families/${familyId}`);
    for (const { id } of guardians) await admin.delete(`/api/guardians/${id}`);
    await admin.dispose();
  }
});

test.describe('administration', () => {
  test.use({ storageState: SESSIONS.admin });

  for (const path of ADMIN_PAGES) {
    test(`page ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expectAccessible(page);
    });
  }

  test('an internal meeting’s attendance, and a year of the archive', async ({ page }) => {
    await page.goto('/admin/presences');
    await page.getByRole('link', { name: 'Préparation des conseils d’école' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Présences · Préparation des conseils d’école');
    await expectAccessible(page);
    await page.goto('/admin/archives');
    await page.getByRole('list', { name: 'Archives' }).getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Archive \d{4}-\d{4}$/);
    await expectAccessible(page);
  });

  test('a group of duplicates, its records side by side', async ({ page }) => {
    // The demonstration's groups wait for a decision: the backend looks for them as it starts.
    await page.goto('/admin/doublons');
    await page.getByRole('list', { name: 'Doublons : à valider' }).getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Doublon');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Voir la fiche finale' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fiche finale');
    await expectAccessible(page);
  });

  test('an account, its confirmation steps and a refused form', async ({ page, newAccount }) => {
    const address = await newAccount('EDITOR');
    await page.goto(`/admin/comptes?recherche=${address}`);
    await page.getByRole('link', { name: 'Essai', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Essai');
    await expectAccessible(page);

    const record = new URL(page.url()).pathname;
    for (const step of ['desactiver', 'supprimer']) {
      await page.goto(`${record}/${step}`);
      await expectAccessible(page);
    }

    await page.goto('/admin/jetons/nouveau');
    await page.getByRole('button', { name: 'Créer le jeton' }).click();
    await expect(page.getByLabel('Nom du jeton')).toBeFocused();
    await expectAccessible(page);
  });

  test('a school, a year, their confirmation steps and a refused form', async ({ page }) => {
    await page.goto('/admin/etablissements?recherche=Jules');
    await page.getByRole('link', { name: 'Jules Verne', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Collège Jules Verne');
    await expectAccessible(page);
    await page.goto(`${new URL(page.url()).pathname}/supprimer`);
    await expectAccessible(page);

    await page.goto('/admin/annees');
    await page.getByRole('row').filter({ hasText: 'En cours' }).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Année /);
    await expectAccessible(page);
    await page.goto(`${new URL(page.url()).pathname}/supprimer`);
    await expectAccessible(page);

    await page.goto('/admin/etablissements/nouveau');
    await page.getByRole('button', { name: 'Créer l’établissement' }).click();
    await expect(page.getByLabel('Nom court')).toBeFocused();
    await expectAccessible(page);
  });

  test('the team, a mandate, a person, their steps and a refused form', async ({ page }) => {
    await page.goto('/admin/mandats');
    // Every button of the table names its row, for those who reach it by the keyboard alone.
    const team = page.getByRole('region', { name: /^Bureau, / });
    for (const label of await team.getByRole('button').evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? ''),
    )) {
      expect(label).toMatch(/^(Monter|Descendre) .+, .+ Démo$/);
    }
    await team.getByRole('button').first().focus();
    await expect(team.getByRole('button').first()).toBeFocused();

    await page.getByRole('link', { name: /^Modifier : Présidence/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Présidence, /);
    await expectAccessible(page);
    const record = new URL(page.url()).pathname;
    for (const step of ['fin', 'supprimer']) {
      await page.goto(`${record}/${step}`);
      await expectAccessible(page);
    }

    await page.goto('/admin/mandats');
    await page.getByRole('link', { name: 'Dominique Démo', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dominique Démo');
    await expectAccessible(page);
    await page.goto(`${new URL(page.url()).pathname}/supprimer`);
    await expectAccessible(page);

    await page.goto('/admin/mandats');
    await page.getByRole('link', { name: /^Reconduire / }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Reconduire l’équipe/);
    await expectAccessible(page);

    await page.goto('/admin/mandats/nouveau');
    await page.getByRole('button', { name: 'Ajouter le mandat' }).click();
    await expect(page.getByLabel('Prénom')).toBeFocused();
    await expectAccessible(page);
  });

  for (const [list, name] of [
    ['/admin/pages', 'Informations pratiques'],
    ['/admin/actions', 'Bourse aux vêtements'],
    ['/admin/actualites', 'Une belle bourse d’automne'],
    ['/admin/agenda', 'Bourse aux vêtements de printemps'],
  ] as const) {
    test(`a content of ${list}, its preview, its steps and a refused publication`, async ({ page }) => {
      await page.goto(list);
      await page.getByRole('link', { name, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
      // The editor is there before the page is measured.
      await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
      await expectAccessible(page);
      const record = new URL(page.url()).pathname;
      for (const step of ['apercu', 'supprimer', '?erreur=missing_alt_text&fichiers=demo-media-affiche']) {
        await page.goto(step.startsWith('?') ? `${record}${step}` : `${record}/${step}`);
        await expectAccessible(page);
      }
    });
  }

  test('a refused form of a page', async ({ page }) => {
    await page.goto('/admin/pages/nouvelle');
    await page.getByRole('button', { name: 'Créer la page' }).click();
    await expect(page.getByLabel('Titre', { exact: true })).toBeFocused();
    await expectAccessible(page);
  });

  test('a place and a school with its information', async ({ page }) => {
    await page.goto('/admin/agenda/lieux');
    await page.getByRole('link', { name: 'Espace Monestié', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Espace Monestié');
    await expectAccessible(page);
    await page.goto('/admin/etablissements?recherche=Jules');
    await page.getByRole('link', { name: 'Jules Verne', exact: true }).click();
    await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
    await expectAccessible(page);
  });

  test('a redirect, its refused form and its deletion step', async ({ page }) => {
    await page.goto('/admin/redirections?recherche=lequipe-alpe');
    await page.getByRole('link', { name: '/lassociation/lequipe-alpe', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Redirection');
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Supprimer', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Supprimer la redirection');
    await expectAccessible(page);
    await page.goto('/admin/redirections/nouvelle');
    await page.getByLabel('Ancienne adresse').fill('/');
    await page.getByLabel('Destination').fill('http://example.org');
    await page.getByRole('button', { name: 'Ajouter la redirection' }).click();
    await expect(page.getByText('/ma-famille et les adresses sous /admin')).toBeVisible();
    await expectAccessible(page);
  });

  test('the toolbar of the editor, from the keyboard', async ({ page }) => {
    await page.goto('/admin/pages/nouvelle');
    const toolbar = page.getByRole('toolbar', { name: 'Mise en forme' });
    await expect(toolbar).toBeVisible();
    await page.getByLabel('Chapeau').focus();
    await page.keyboard.press('Tab');
    // One stop for the whole toolbar, then the arrows from button to button.
    const first = toolbar.getByRole('button').first();
    await expect(first).toBeFocused();
    const names = await toolbar.getByRole('button', { disabled: false }).evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
    for (const name of names.slice(1)) {
      await page.keyboard.press('ArrowRight');
      await expect(toolbar.getByRole('button', { name: name ?? '', exact: true })).toBeFocused();
    }
    expect(names.every(Boolean)).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: 'Contenu' })).toBeFocused();
  });

  test('the unfolded menu of a phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/admin/comptes');
    await page.locator('summary', { hasText: 'Menu' }).press('Enter');
    await expect(page.getByRole('link', { name: 'Journal d’audit' })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(STANDARD).analyze();
    expect(violations).toEqual([]);
  });
});

test('the skip link leads to the content, and the focus stays visible', async ({ page }) => {
  await page.goto('/connexion');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Aller au contenu' });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Adresse e-mail')).toBeFocused();

  await page.keyboard.press('Tab');
  const button = page.getByRole('button', { name: 'Recevoir un lien de connexion' });
  await expect(button).toBeFocused();
  // The ring of the design system, which the button's own shadow must not replace.
  await expect(button).toHaveCSS('box-shadow', /rgb\(0, 107, 145\) 0px 0px 0px 5px/);
});
