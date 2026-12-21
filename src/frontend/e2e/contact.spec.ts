import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { messagesWith } from './support/mailpit';
import { SESSIONS, apiAs, expect, test, uniqueAddress } from './support/test';

// The API refuses what is sent sooner than this after the form is shown.
const FILLING_MS = 3100;

const title = (page: Page) => page.getByRole('heading', { level: 1 });

test.describe('contact form', () => {
  let admin: APIRequestContext;
  const names: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    // The messages the test sent, found by the name it gave.
    const inbox = await (await admin.get('/api/contact-messages?pageSize=100')).json();
    const handled = await (await admin.get('/api/contact-messages?state=HANDLED&pageSize=100')).json();
    for (const { id, name } of [...inbox.items, ...handled.items] as { id: string; name: string }[]) {
      if (names.includes(name)) await admin.delete(`/api/contact-messages/${id}`);
    }
    names.splice(0);
    await admin.dispose();
  });

  async function fill(page: Page, message: string): Promise<string> {
    const name = `Essai ${randomUUID().slice(0, 8)}`;
    names.push(name);
    await page.getByLabel('Votre nom').fill(name);
    await page.getByLabel('Votre adresse e-mail').fill(uniqueAddress());
    await page.getByLabel('Votre message').fill(message);
    await page.waitForTimeout(FILLING_MS);
    return name;
  }

  async function expectMailed(name: string, to: string[], cc: string[]): Promise<void> {
    await expect.poll(async () => (await messagesWith(name)).length).toBe(1);
    const [mail] = await messagesWith(name);
    expect(mail?.To.map(({ Address }) => Address)).toEqual(to);
    expect((mail?.Cc ?? []).map(({ Address }) => Address)).toEqual(cc);
  }

  test('sends a message about an action to its team, the general address in copy', async ({ page }) => {
    await page.goto('/actions/bourse-aux-vetements');
    await page.getByRole('link', { name: 'Contacter la commission' }).click();
    await expect(title(page)).toHaveText('Écrivez-nous');
    await expect(page.getByLabel('À qui souhaitez-vous écrire ?')).toHaveValue('action:bourse-aux-vetements');

    const name = await fill(page, 'Bonjour,\nune question sur les dépôts.');
    await page.getByRole('button', { name: 'Envoyer le message' }).click();
    await expect(page.getByRole('status')).toContainText('Votre message est envoyé');
    await expectMailed(name, ['bourse@example.org'], ['contact@example.org']);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('sends a general message to the general address', async ({ page }) => {
      await page.goto('/contact?sujet=MEMBERSHIP');
      await expect(page.getByLabel('À qui souhaitez-vous écrire ?')).toHaveValue('MEMBERSHIP');
      const name = await fill(page, 'Comment adhérer par chèque ?');
      await page.getByRole('button', { name: 'Envoyer le message' }).click();
      await expect(page.getByRole('status')).toContainText('Votre message est envoyé');
      await expectMailed(name, ['contact@example.org'], []);
    });

    test('explains what is missing next to each field, and keeps what was typed', async ({ page }) => {
      await page.goto('/contact');
      await page.getByLabel('Votre nom').fill('Camille');
      await page.getByRole('button', { name: 'Envoyer le message' }).click();

      await expect(page.getByLabel('À qui souhaitez-vous écrire ?')).toHaveAccessibleDescription(/Choisissez à qui/);
      await expect(page.getByLabel('Votre adresse e-mail')).toHaveAccessibleDescription(/Saisissez votre adresse/);
      await expect(page.getByLabel('Votre message')).toHaveAccessibleDescription(/Écrivez votre message/);
      await expect(page.getByLabel('Votre nom')).toHaveValue('Camille');
    });
  });

  test('says when one address sent too many messages, and keeps the text', async ({ page }) => {
    const email = uniqueAddress();
    // Five a quarter of an hour, as the API counts them.
    for (let sent = 0; sent < 5; sent += 1) {
      const name = `Essai ${randomUUID().slice(0, 8)}`;
      names.push(name);
      const response = await admin.post('/api/contact', {
        data: { name, email, topic: 'OTHER', message: 'Bonjour', startedAt: Date.now() - 5000 },
      });
      expect(response.status()).toBe(202);
    }

    await page.goto('/contact?sujet=OTHER');
    await page.getByLabel('Votre nom').fill('Camille');
    await page.getByLabel('Votre adresse e-mail').fill(email);
    await page.getByLabel('Votre message').fill('Un message de trop');
    await page.waitForTimeout(FILLING_MS);
    await page.getByRole('button', { name: 'Envoyer le message' }).click();

    await expect(page.getByRole('form', { name: 'Nous écrire' }).getByRole('alert')).toContainText('Trop de messages');
    await expect(page.getByLabel('Votre message')).toHaveValue('Un message de trop');
  });
});

test.describe('membership', () => {
  test('offers the year joined today, its fee, and its form once set', async ({ page, playwright, baseURL }, info) => {
    // One project only: the school year is one record, which runs side by side would share.
    test.skip(info.project.name === 'phone', 'Shared record');
    const admin = await apiAs(playwright, baseURL, 'admin');
    const { schoolYear, firstYear } = await (await admin.get('/api/public/membership')).json();
    const years = await (await admin.get('/api/school-years?pageSize=100')).json();
    const year = (years.items as { id: string; firstYear: number; helloAssoFormSlug: string | null }[]).find(
      (each) => each.firstYear === firstYear,
    );
    if (!year) throw new Error('No demonstration year');
    try {
      // Without a form: no button that leads nowhere.
      await admin.patch(`/api/school-years/${year.id}`, { data: { helloAssoFormSlug: null } });
      await page.goto('/adhesion');
      await expect(title(page)).toHaveText('Adhésion');
      await expect(page.getByRole('main')).toContainText(`Les adhésions pour ${schoolYear} ouvrent bientôt`);
      await expect(page.getByRole('link', { name: /sur HelloAsso/ })).toHaveCount(0);
      await expect(page.getByRole('complementary', { name: 'Cotisation' })).toContainText('10,00 €');

      // The cache of the site keeps the year a while: the API says what the next load will show.
      const form = `adhesion-essai-${randomUUID().slice(0, 8)}`;
      await admin.patch(`/api/school-years/${year.id}`, { data: { helloAssoFormSlug: form } });
      expect((await (await admin.get('/api/public/membership')).json()).helloAssoFormSlug).toBe(form);
    } finally {
      await admin.patch(`/api/school-years/${year.id}`, { data: { helloAssoFormSlug: year.helloAssoFormSlug } });
      await admin.dispose();
    }
  });
});

test.describe('home page', () => {
  test('holds the hook, figures, actions, agenda, news, schools and membership banner', async ({ page }) => {
    await page.goto('/');
    await expect(title(page)).toContainText('Le bien-être de l’élève');
    await expect(page.getByRole('region', { name: 'L’association en chiffres' })).toContainText('familles adhérentes');
    await expect(page.getByRole('region', { name: 'Ce que nous faisons, concrètement' })).toContainText('Bourse aux vêtements');
    await expect(page.getByRole('region', { name: 'L’agenda de l’association' })).toContainText('Bourse aux vêtements de printemps');
    await expect(page.getByRole('region', { name: 'Les dernières nouvelles' })).toContainText('Une belle bourse d’automne');
    await expect(page.getByRole('region', { name: 'Présents de la maternelle au lycée' })).toContainText('Jules Verne');
    await page.getByRole('region', { name: /par famille/ }).getByRole('link', { name: 'Adhérer' }).click();
    await expect(title(page)).toHaveText('Adhésion');
  });
});

test.describe('form sendings', () => {
  test.use({ storageState: SESSIONS.admin });

  test('stay under 1 MB, except the media library’s files', async ({ request }) => {
    const body = 'x'.repeat(2 * 1024 * 1024);
    expect((await request.post('/contact', { data: body })).status()).toBe(413);
    expect((await request.post('/admin/familles', { data: body })).status()).toBe(413);
    expect((await request.post('/admin/mediatheque', { data: body, maxRedirects: 0 })).status()).toBe(200);
  });
});
