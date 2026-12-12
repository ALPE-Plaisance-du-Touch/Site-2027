import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test, uniqueAddress } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();

// The form refuses what is sent sooner than this after it is shown.
const FILLING_MS = 5000;

test.describe('contact messages', () => {
  test.use({ storageState: SESSIONS.editeur });

  let admin: APIRequestContext;
  const created: string[] = [];

  test.beforeEach(async ({ playwright, baseURL }) => {
    admin = await apiAs(playwright, baseURL, 'admin');
  });

  test.afterEach(async () => {
    for (const id of created.splice(0)) await admin.delete(`/api/contact-messages/${id}`);
    await admin.dispose();
  });

  /** Sent as the contact form will send it, by a visitor of its own. */
  async function receive(name: string): Promise<string> {
    const sent = await admin.post('/api/contact', {
      data: { name, email: uniqueAddress(), topic: 'MEMBERSHIP', message: 'Bonjour,\n\nune question.', startedAt: Date.now() - FILLING_MS },
    });
    expect(sent.status()).toBe(202);
    const inbox = await (await admin.get('/api/contact-messages?topic=MEMBERSHIP&pageSize=100')).json();
    const id = (inbox.items as { id: string; name: string }[]).find((item) => item.name === name)?.id;
    if (!id) throw new Error('Message not stored');
    created.push(id);
    return id;
  }

  test('are read and marked as handled', async ({ page }) => {
    const name = `Essai ${randomUUID().slice(0, 8)}`;
    await receive(name);

    await page.goto('/admin');
    await expect(page.getByRole('region', { name: 'Messages de contact' })).toContainText(/à traiter/);
    await page.getByRole('link', { name: 'Lire les messages →' }).click();
    await expect(title(page)).toHaveText('Messages de contact');

    await page.getByRole('link', { name, exact: true }).click();
    const message = page.getByRole('article', { name: `Message de ${name}` });
    await expect(message).toContainText('L’adhésion');
    await expect(message).toContainText('une question.');
    await message.getByRole('button', { name: 'Marquer comme traité' }).click();
    await expect(notice(page)).toContainText('Message marqué comme traité');
    await expect(page.getByRole('article', { name: `Message de ${name}` })).toContainText(
      /Traité le .* par Sacha Démo/,
    );

    await page.goto('/admin/messages?etat=traites&sujet=MEMBERSHIP');
    await expect(page.getByRole('list', { name: 'Messages traités' })).toContainText(name);
    await page.goto('/admin/messages?sujet=MEMBERSHIP');
    await expect(page.getByRole('main')).not.toContainText(name);
  });
});

test.describe('settings', () => {
  test.use({ storageState: SESSIONS.admin });

  test('are set by an administrator and journaled', async ({ page, playwright, baseURL }, info) => {
    // One project only: the settings are one record, which runs side by side would share.
    test.skip(info.project.name === 'phone', 'Shared record');
    const admin = await apiAs(playwright, baseURL, 'admin');
    const before = await (await admin.get('/api/settings')).json();
    // Never set before: a page still showing an older value fails.
    const linkedin = `https://www.linkedin.com/company/essai-${randomUUID().slice(0, 8)}`;
    try {
      // Read once, so that the site holds the settings in its cache.
      await page.goto('/');
      await expect(page.getByRole('contentinfo')).toBeVisible();

      await page.goto('/admin/reglages');
      await expect(title(page)).toHaveText('Réglages');
      await page.getByLabel('Adresse de contact générale').fill('pas une adresse');
      await page.getByRole('button', { name: 'Enregistrer les réglages' }).click();
      await expect(page.getByLabel('Adresse de contact générale')).toHaveAccessibleDescription(/n’est pas valide/);

      await page.getByLabel('Adresse de contact générale').fill('Ecrire@Example.org');
      await page.getByLabel('Trésorerie (facultatif)', { exact: true }).fill('tresorerie-essai@example.org');
      await page.getByLabel('Page LinkedIn').fill(linkedin);
      await page.getByLabel('Association sur HelloAsso').fill('https://www.helloasso.com/associations/essai-alpe');
      await page.getByRole('button', { name: 'Enregistrer les réglages' }).click();
      await expect(notice(page)).toContainText('Réglages enregistrés');
      await expect(page.getByLabel('Adresse de contact générale')).toHaveValue('ecrire@example.org');
      await expect(page.getByLabel('Association sur HelloAsso')).toHaveValue('essai-alpe');

      const shown = await (await admin.get('/api/public/settings')).json();
      expect(shown).toMatchObject({ linkedinUrl: linkedin, helloAssoOrganization: 'essai-alpe' });
      // The site shows the change at the next load, cache or not.
      await page.goto('/');
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
        'href',
        linkedin,
      );
      await page.goto('/admin/journal?objet=SETTINGS');
      await expect(page.getByRole('main')).toContainText('Réglages modifiés : adresse de contact générale');
    } finally {
      await admin.patch('/api/settings', { data: before });
      await admin.dispose();
    }
  });
});
