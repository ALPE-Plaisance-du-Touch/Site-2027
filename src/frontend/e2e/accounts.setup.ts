import { signInLink, messagesTo } from './support/mailpit';
import { SESSIONS, askForLink, test as setup } from './support/test';

// Once per role: the API sends five links at most to an address every 15 minutes.
for (const [name, path] of Object.entries(SESSIONS)) {
  setup(`sign in as ${name}`, async ({ page }) => {
    const address = `${name}@example.org`;
    const { length: received } = await messagesTo(address);
    await askForLink(page, address);
    await page.goto(await signInLink(address, received + 1));
    await page.getByRole('button', { name: 'Me connecter' }).click();
    await page.waitForURL(/\/admin/);
    await page.context().storageState({ path });
  });
}
