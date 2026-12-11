import { messagesTo, signInLink } from './support/mailpit';
import { askForLink, expect, test, unfoldMenu, uniqueAddress } from './support/test';

const SENT = 'Si cette adresse nous est connue';

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled });

    test('a link signs in once, and signing out ends the session', async ({ page, newAccount }) => {
      const address = await newAccount('EDITOR');
      await askForLink(page, address);
      await expect(page.getByRole('status')).toContainText(SENT);
      await expect(page).toHaveTitle(/^Lien envoyé/);

      // Opening the page is not enough to use the link: mail scanners do it.
      const link = await signInLink(address);
      await page.goto(link);
      await page.goto(link);
      await page.getByRole('button', { name: 'Me connecter' }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tableau de bord');
      await expect(page.getByText(/^Bonjour Essai\. Année scolaire /)).toBeVisible();

      await unfoldMenu(page);
      await page.getByRole('button', { name: 'Se déconnecter' }).click();
      await expect(page).toHaveURL(/\/connexion$/);
      expect(await page.context().cookies()).toEqual([]);
      await page.goto('/admin');
      await expect(page).toHaveURL(/\/connexion$/);

      await page.goto(link);
      await page.getByRole('button', { name: 'Me connecter' }).click();
      await expect(page.getByRole('status')).toContainText('Ce lien n’est plus valable');
      await expect(page.getByLabel('Adresse e-mail')).toBeVisible();
    });

    test('an unknown address gets the same answer and no e-mail', async ({ page }) => {
      const address = uniqueAddress();
      await askForLink(page, address);

      await expect(page.getByRole('status')).toContainText(SENT);
      expect(page.url()).not.toContain('example.org');
      expect(await messagesTo(address)).toEqual([]);
    });
  });
}

test('an invalid address is explained next to its field', async ({ page }) => {
  await page.goto('/connexion?error=invalid_email');
  const field = page.getByLabel('Adresse e-mail');

  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/n’est pas valide/);
  await expect(field).toBeFocused();
});

test('Google is not offered when it is not configured', async ({ page }) => {
  await page.goto('/connexion');
  await expect(page.getByRole('button', { name: /lien de connexion/ })).toBeVisible();
  await expect(page.getByText('Google')).toHaveCount(0);
});
