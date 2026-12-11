import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const notice = (page: Page, text: string | RegExp) => page.getByRole('status').getByText(text);

/** A day in Paris some days from now, as a date field takes it. */
const day = (fromNow: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + fromNow * 86_400_000));

/** Removes the news, events and places a test created, whatever it left behind. */
async function removeAll(playwright: Parameters<typeof apiAs>[0], baseURL: string | undefined, tag: string) {
  const api = await apiAs(playwright, baseURL, 'editeur');
  const mine = (items: { id: string; slug?: string; name?: string }[]) =>
    items.filter(({ slug, name }) => (slug ?? name ?? '').toLowerCase().includes(tag));
  const news = (await (await api.get('/api/news', { params: { search: tag, pageSize: 100 } })).json()).items;
  for (const { id } of mine(news)) expect((await api.delete(`/api/news/${id}`)).status()).toBe(204);
  for (const when of ['upcoming', 'past']) {
    const events = (await (await api.get('/api/events', { params: { when, pageSize: 100 } })).json()).items;
    for (const { id } of mine(events)) expect((await api.delete(`/api/events/${id}`)).status()).toBe(204);
  }
  const places = (await (await api.get('/api/places')).json()).items;
  for (const { id } of mine(places)) expect((await api.delete(`/api/places/${id}`)).status()).toBe(204);
  await api.dispose();
}

test.describe('an editor', () => {
  test.use({ storageState: SESSIONS.editeur });
  let tag = '';

  test.beforeEach(() => {
    tag = `essai-${randomUUID().slice(0, 8)}`;
  });

  test.afterEach(async ({ playwright, baseURL }) => {
    await removeAll(playwright, baseURL, tag);
  });

  test('writes a news item with its categories and schools, schedules it, then finds it again', async ({ page }) => {
    await page.goto('/admin/actualites/nouvelle');
    await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
    await page.getByLabel('Titre', { exact: true }).fill(`Actualité ${tag}`);
    await page.getByLabel('Chapeau').fill('Ce qui s’est passé.');
    await page.getByRole('combobox', { name: 'Image à la une' }).selectOption({ label: 'cour-de-recreation.jpg' });
    for (const name of ['Bourse aux vêtements', 'Commission cantine', 'Alphonse Daudet', 'Jacques Prévert']) {
      await page.getByRole('checkbox', { name, exact: true }).check();
    }
    await press(page, 'Créer l’actualité');
    await expect(notice(page, 'Actualité créée, en brouillon')).toBeVisible();

    await page.getByLabel('Date de publication').fill(`${day(1)}T09:00`);
    await press(page, 'Publier');
    await expect(notice(page, 'Publication enregistrée')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Publication' })).toContainText('Programmé');

    await page.goto('/admin/actualites?etat=programmees');
    const row = page.getByRole('row').filter({ hasText: `Actualité ${tag}` });
    await expect(row).toContainText('Bourse aux vêtements, Commission cantine');
    await expect(row).toContainText('Programmé');

    await page.goto('/admin/actualites');
    await page.getByLabel('Catégorie').selectOption({ label: 'Commission cantine' });
    await page.getByLabel('Titre').fill(tag);
    await press(page, 'Filtrer');
    await expect(page.getByRole('row')).toHaveCount(2);
    await expect(title(page)).toHaveText('Actualités');
    await expect(page.getByText('1 actualité pour ces filtres, dont 0 brouillon')).toBeVisible();
  });

  test('is told next to the end that it comes before the start', async ({ page }) => {
    await page.goto('/admin/agenda/nouveau');
    await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
    await page.getByLabel('Titre', { exact: true }).fill(`Réunion ${tag}`);
    await page.getByLabel('Type').selectOption({ label: 'Réunion' });
    await page.getByLabel('Premier jour').fill(day(5));
    await page.getByLabel('Heure de début').fill('20:00');
    await page.getByLabel('Dernier jour').fill(day(5));
    await page.getByLabel('Heure de fin').fill('18:00');
    await press(page, 'Créer l’événement');
    await expect(page.getByLabel('Dernier jour')).toHaveAccessibleDescription(/La fin vient après le début/);
  });

  test('sees its drafts and the next events on the dashboard', async ({ page }) => {
    await page.goto('/admin');
    await expect(title(page)).toHaveText('Tableau de bord');
    // The demonstration keeps an action in draft; tests running beside may add their own.
    await expect(page.getByRole('region', { name: 'Brouillons en cours' }).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Prochains événements' }).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Nouvelle actualité' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Nouvel événement' })).toBeVisible();
  });

  test('keeps a place where an event took place, and finds past events under « Passés »', async ({ page }) => {
    await page.goto('/admin/agenda?quand=passes');
    await expect(page.getByRole('row').filter({ hasText: 'Assemblée générale' })).toBeVisible();
    await page.goto('/admin/agenda');
    await expect(page.getByRole('row').filter({ hasText: 'Assemblée générale' })).toHaveCount(0);

    await page.goto('/admin/agenda/lieux');
    await page.getByRole('link', { name: 'Espace Monestié', exact: true }).click();
    await expect(page.getByText(/ne se supprime pas/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Supprimer le lieu' })).toHaveCount(0);
  });
});

test.describe('an editor without JavaScript', () => {
  test.use({ storageState: SESSIONS.editeur, javaScriptEnabled: false });
  let tag = '';

  test.beforeEach(() => {
    tag = `essai-${randomUUID().slice(0, 8)}`;
  });

  test.afterEach(async ({ playwright, baseURL }) => {
    await removeAll(playwright, baseURL, tag);
  });

  test('announces a sale on two days at a new place, then notes an internal meeting', async ({ page }) => {
    await page.goto('/admin/agenda/nouveau');
    await page.getByLabel('Titre', { exact: true }).fill(`Bourse ${tag}`);
    await page.getByLabel('Type').selectOption({ label: 'Bourse aux vêtements' });
    await page.getByLabel('Journée entière').check();
    await page.getByLabel('Premier jour').fill(day(10));
    await page.getByLabel('Dernier jour').fill(day(11));
    await page.getByLabel('Nom du nouveau lieu').fill(`Salle ${tag}`);
    await page.getByLabel('Adresse du nouveau lieu').fill('Plaisance du Touch');
    await press(page, 'Créer l’événement');
    await expect(title(page)).toHaveText(`Bourse ${tag}`);
    await expect(page.getByRole('combobox', { name: /^Lieu/ })).toHaveValue(/.+/);

    await page.goto('/admin/agenda/nouveau');
    await page.getByLabel('Titre', { exact: true }).fill(`Bureau ${tag}`);
    await page.getByLabel('Type').selectOption({ label: 'Réunion' });
    await page.getByLabel('Premier jour').fill(day(12));
    await page.getByLabel('Heure de début').fill('20:30');
    await page.getByLabel(/^Interne/).check();
    await press(page, 'Créer l’événement');
    await expect(title(page)).toHaveText(`Bureau ${tag}`);

    await page.goto('/admin/agenda');
    await expect(page.getByRole('row').filter({ hasText: `Bourse ${tag}` })).toContainText('Public');
    await expect(page.getByRole('row').filter({ hasText: `Bourse ${tag}` })).toContainText(`Salle ${tag}`);
    await expect(page.getByRole('row').filter({ hasText: `Bureau ${tag}` })).toContainText('Interne');
  });
});

test.describe('a member of the bureau', () => {
  test.use({ storageState: SESSIONS.bureau });

  test('sees the dashboard without the content parts, and no content screen', async ({ page }) => {
    await page.goto('/admin');
    await expect(title(page)).toHaveText('Tableau de bord');
    await expect(page.getByRole('region', { name: 'Brouillons en cours' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Nouvelle actualité' })).toHaveCount(0);
    for (const path of ['/admin/actualites', '/admin/agenda', '/admin/agenda/lieux']) {
      await page.goto(path);
      await expect(title(page)).toHaveText('Accès refusé');
    }
  });
});
