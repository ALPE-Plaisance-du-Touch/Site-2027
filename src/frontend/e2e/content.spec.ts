import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const tool = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Mise en forme' }).getByRole('button', { name, exact: true });

/** The blocks of the closed list, as the API checks them. */
const ALLOWED = new Set([
  'doc', 'paragraph', 'heading', 'text', 'hardBreak', 'bulletList', 'orderedList', 'listItem',
  'blockquote', 'image', 'callout', 'table', 'tableRow', 'tableHeader', 'tableCell', 'columns',
  'column', 'button', 'document', 'audio',
]);

interface Node {
  type: string;
  content?: Node[];
  marks?: { type: string }[];
}

const typesOf = (node: Node): string[] => [
  node.type,
  ...(node.marks ?? []).map(({ type }) => `mark:${type}`),
  ...(node.content ?? []).flatMap(typesOf),
];

/** Removes what a test created, through the API, whatever it left behind. */
async function removeContents(
  playwright: Parameters<typeof apiAs>[0],
  baseURL: string | undefined,
  tag: string,
): Promise<void> {
  const api = await apiAs(playwright, baseURL, 'editeur');
  for (const kind of ['pages', 'actions']) {
    const { items } = (await (await api.get(`/api/${kind}`)).json()) as { items: { id: string; slug: string }[] };
    // Children before their parents.
    for (const { id } of items.filter(({ slug }) => slug.includes(tag)).reverse()) {
      expect((await api.delete(`/api/${kind}/${id}`)).status()).toBe(204);
    }
  }
  await api.dispose();
}

/** The preview of the content open in the page, its blocks rendered by the site's components. */
async function expectRenderedBlocks(preview: Locator, caption?: string): Promise<void> {
  await expect(preview.getByRole('heading', { level: 2, name: 'Horaires' })).toBeVisible();
  await expect(preview.locator('strong', { hasText: 'important' })).toBeVisible();
  await expect(preview.getByRole('link', { name: 'Voir le site' })).toHaveAttribute('href', 'https://example.org');
  await expect(preview.getByRole('listitem')).toHaveText(['Premier', 'Second']);
  if (caption) await expect(preview.locator('figcaption')).toContainText(caption);
}

test.describe('an editor with JavaScript', () => {
  test.use({ storageState: SESSIONS.editeur });
  let tag = '';

  test.beforeEach(() => {
    tag = `essai-${randomUUID().slice(0, 8)}`;
  });

  test.afterEach(async ({ playwright, baseURL }) => {
    await removeContents(playwright, baseURL, tag);
  });

  test('adds a recording to a page, published once it has a transcript, and played by a visitor', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const api = await apiAs(playwright, baseURL, 'editeur');
    const file = { name: `${tag}.wav`, mimeType: 'audio/wav', buffer: readFileSync(join(__dirname, 'fixtures', 'note.wav')) };
    const uploaded = await api.post('/api/media', { multipart: { file } });
    expect(uploaded.status()).toBe(201);
    const { id } = (await uploaded.json()) as { id: string };
    try {
      await page.goto('/admin/pages/nouvelle');
      await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
      await page.getByLabel('Titre', { exact: true }).fill(`Page ${tag}`);
      await page.getByLabel('Adresse de la page').fill(tag);
      await tool(page, 'Enregistrement sonore').click();
      const picker = page.getByRole('dialog', { name: 'Choisir un enregistrement sonore' });
      await picker.getByLabel('Rechercher').fill(tag);
      await picker.getByRole('button', { name: new RegExp(tag) }).click();
      await expect(page.getByText('manquante.')).toBeVisible();
      await page.getByLabel('Titre (facultatif)').fill('Une note');
      await press(page, 'Créer la page');
      await expect(title(page)).toHaveText(`Page ${tag}`);

      await press(page, 'Publier');
      await expect(page.getByRole('status').getByText(/^Publication impossible.*transcription/)).toBeVisible();
      await expect(page.getByRole('link', { name: `Ouvrir le fichier ${id}` })).toHaveAttribute('href', `/admin/mediatheque/${id}`);
      expect((await api.patch(`/api/media/${id}`, { data: { transcript: 'Une seule note.' } })).status()).toBe(200);
      await press(page, 'Publier');
      // Shown once published only: the notice before also speaks of publication.
      await expect(page.getByRole('button', { name: 'Repasser en brouillon' })).toBeVisible();

      await page.goto(`/${tag}`);
      const player = page.getByLabel('Une note', { exact: true });
      await expect(player).toBeVisible();
      // Muted: a browser plays no sound before the visitor has clicked.
      await player.evaluate((audio: HTMLAudioElement) => {
        audio.muted = true;
        return audio.play();
      });
      await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0);
      await expect(page.getByRole('link', { name: 'Télécharger Une note (WAV, 16 ko)' })).toHaveAttribute('download', `${tag}.wav`);
      await page.getByText('Transcription de Une note').click();
      await expect(page.getByText('Une seule note.')).toBeVisible();

      // The site relays a part of the file as the API gives it: Safari plays nothing otherwise.
      const part = await page.request.get(`/api/media/${id}/file`, { headers: { range: 'bytes=0-1' } });
      expect(part.status()).toBe(206);
      expect(part.headers()['content-range']).toBe('bytes 0-1/16044');
    } finally {
      await removeContents(playwright, baseURL, tag);
      expect((await api.delete(`/api/media/${id}`)).status()).toBe(204);
      await api.dispose();
    }
  });

  test('writes a page with the toolbar, sees it saved by itself, previews, publishes and orders it', async ({
    page,
    playwright,
    baseURL,
  }) => {
    // A parent of its own, so that tests running side by side do not reorder each other's pages.
    const api = await apiAs(playwright, baseURL, 'editeur');
    const parent = await (await api.post('/api/pages', { data: { title: `Parent ${tag}`, slug: `${tag}-parent` } })).json();
    await api.post('/api/pages', { data: { title: `Sœur ${tag}`, slug: `${tag}-soeur`, parentId: parent.id } });
    await api.dispose();

    await page.goto('/admin/pages/nouvelle');
    await expect(title(page)).toHaveText('Nouvelle page');
    // The Markdown field gives way to the editor once JavaScript runs.
    await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
    await page.getByLabel('Titre', { exact: true }).fill(`Page ${tag}`);
    await page.getByLabel('Adresse de la page').fill(tag);
    await page.getByLabel('Page parente').selectOption({ label: `Parent ${tag}` });
    const editor = page.getByRole('textbox', { name: 'Contenu' });
    await editor.click();

    await editor.pressSequentially('Un texte ');
    await tool(page, 'Gras').click();
    await editor.pressSequentially('important');
    await tool(page, 'Gras').click();
    await page.keyboard.press('Enter');

    await tool(page, 'Titre de section').click();
    await expect(tool(page, 'Titre de section')).toHaveAttribute('aria-pressed', 'true');
    await editor.pressSequentially('Horaires');
    await page.keyboard.press('Enter');

    await editor.pressSequentially('Voir le site');
    await page.keyboard.press('Shift+Home');
    // ProseMirror reads the selection a moment later on Android: wait until it holds the text.
    await expect
      .poll(() => editor.evaluate((element) => (element as HTMLElement & { editor: { state: { selection: { empty: boolean } } } }).editor.state.selection.empty))
      .toBe(false);
    await tool(page, 'Lien').click();
    await page.getByRole('dialog', { name: 'Lien' }).getByLabel('Adresse').fill('https://example.org');
    await press(page, 'Appliquer');
    // The dialog gives the focus back a moment later: keys pressed before would be lost.
    await expect(page.getByRole('dialog', { name: 'Lien' })).toBeHidden();
    await expect(editor).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect
      .poll(() =>
        editor.evaluate(
          (element) =>
            (element as HTMLElement & { editor: { state: { selection: { $from: { parent: { textContent: string } } } } } }).editor.state.selection.$from.parent
              .textContent,
        ),
      )
      .toBe('');

    await tool(page, 'Liste à puces').click();
    await editor.pressSequentially('Premier');
    await page.keyboard.press('Enter');
    await editor.pressSequentially('Second');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');

    await tool(page, 'Image').click();
    await page.getByRole('dialog', { name: 'Choisir une image' }).getByRole('button', { name: /cour-de-recreation\.jpg/ }).click();
    await page.getByLabel('Légende').fill('La cour au printemps');

    await editor.click();
    await page.keyboard.press('Control+End');
    await tool(page, 'Encadré').click();
    await page.keyboard.type('Pensez au goûter.');
    await page.keyboard.press('Control+End');
    await tool(page, 'Tableau').click();
    await page.keyboard.type('Jour');
    await page.keyboard.press('Control+End');
    await tool(page, 'Deux colonnes').click();
    await page.keyboard.type('À gauche');

    await press(page, 'Créer la page');
    await expect(page.getByRole('status').getByText('Page créée, en brouillon')).toBeVisible();
    await expect(title(page)).toHaveText(`Page ${tag}`);

    // A draft saves itself a few seconds after a change.
    await expect(page.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Contenu' }).getByText('Un texte').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Ajouté ensuite.');
    await expect(page.getByText(/^Enregistré automatiquement à /)).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Contenu' })).toContainText('Ajouté ensuite.');

    await page.getByRole('link', { name: 'Aperçu' }).click();
    const preview = page.getByRole('article');
    await expectRenderedBlocks(preview, 'La cour au printemps');
    await expect(preview.getByRole('img', { name: 'Une cour d’école vide, sous un ciel bleu' })).toBeVisible();
    await expect(preview.getByText('Pensez au goûter.')).toBeVisible();
    await expect(preview.getByRole('table')).toContainText('Jour');
    await expect(preview.getByText('À gauche')).toBeVisible();

    await page.getByRole('link', { name: 'Retour à la page' }).click();
    await press(page, 'Publier');
    await expect(page.getByRole('status').getByText('Publication enregistrée')).toBeVisible();

    await page.goto('/admin/pages');
    const row = page.getByRole('row').filter({ hasText: `Page ${tag}` });
    await expect(row).toContainText('Publié');
    const order = async () =>
      (await page.getByRole('row').allInnerTexts()).filter((text) => /^(Page|Sœur) /.test(text.trim().replace(/^└\s*/, '')) && text.includes(tag));
    expect((await order()).map((text) => text.includes('Sœur'))).toEqual([true, false]);
    await row.getByRole('button', { name: `Monter Page ${tag}` }).click();
    await expect(page.getByRole('status').getByText('Ordre enregistré')).toBeVisible();
    expect((await order()).map((text) => text.includes('Sœur'))).toEqual([false, true]);
  });

  test('keeps only the blocks of the closed list from what is pasted', async ({ page }) => {
    await page.goto('/admin/pages/nouvelle');
    const editor = page.getByRole('textbox', { name: 'Contenu' });
    await editor.click();
    await editor.evaluate((element) => {
      const data = new DataTransfer();
      data.setData(
        'text/html',
        '<h1 style="color:red">Titre collé</h1><p><u>souligné</u> <s>barré</s> <code>code</code> <a href="http://example.org">lien http</a></p>' +
          '<img src="https://example.org/photo.jpg" alt="ailleurs"><script>alert(1)</script><hr>' +
          '<table><tr><th>A</th></tr><tr><td><img src="x.png">B</td></tr></table>',
      );
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(editor).toContainText('Titre collé');

    const json = JSON.parse(await page.locator('input[name="bodyJson"]').inputValue()) as Node;
    const types = new Set(typesOf(json));
    for (const type of types) {
      if (!type.startsWith('mark:')) expect(ALLOWED, `pasted ${type}`).toContain(type);
    }
    expect([...types].filter((type) => type.startsWith('mark:'))).toEqual([]);
    expect(types).not.toContain('image');
    expect(JSON.stringify(json)).not.toContain('example.org');
  });

  test('fills an action with its key figures, contacts and image, and publishes it', async ({ page }) => {
    await page.goto('/admin/actions/nouvelle');
    await page.getByLabel('Nom', { exact: true }).fill(`Action ${tag}`);
    await page.getByLabel('Résumé').fill('Une action de démonstration.');
    await page.getByLabel('Adresse de la page').fill(tag);
    await page.getByRole('combobox', { name: 'Image' }).selectOption({ label: 'bourse-aux-vetements.jpg' });
    await page.getByLabel('Adresses de contact').fill('Bourse@Example.org; tresorerie@example.org');
    for (const [n, value, label] of [
      [1, '1 200', 'articles vendus'],
      [2, '40', 'bénévoles'],
      [3, '2', 'éditions par an'],
      [4, '300', 'familles'],
    ] as const) {
      const group = page.getByRole('group', { name: `Chiffre ${n}` });
      await group.getByLabel('Valeur').fill(value);
      await group.getByLabel(/^Libellé/).fill(label);
    }
    await press(page, 'Créer l’action');
    await expect(page.getByRole('status').getByText('Action créée, en brouillon')).toBeVisible();
    await expect(page.getByLabel('Adresses de contact')).toHaveValue('bourse@example.org; tresorerie@example.org');

    await press(page, 'Publier');
    await expect(page.getByRole('status').getByText('Publication enregistrée')).toBeVisible();
    await page.getByRole('link', { name: 'Aperçu' }).click();
    await expect(page.getByRole('article').getByRole('listitem')).toHaveCount(4);
    await expect(page.getByRole('article')).toContainText('1 200articles vendus');
  });
});

test.describe('an editor without JavaScript', () => {
  test.use({ storageState: SESSIONS.editeur, javaScriptEnabled: false });
  let tag = '';

  test.beforeEach(() => {
    tag = `essai-${randomUUID().slice(0, 8)}`;
  });

  test.afterEach(async ({ playwright, baseURL }) => {
    await removeContents(playwright, baseURL, tag);
  });

  test('writes a page in Markdown, which renders as the toolbar would have', async ({ page }) => {
    await page.goto('/admin/pages/nouvelle');
    await page.getByLabel('Titre', { exact: true }).fill(`Page ${tag}`);
    await page.getByLabel('Adresse de la page').fill(tag);
    await page.getByLabel('Contenu').fill(
      'Un texte **important**\n\n## Horaires\n\n[Voir le site](https://example.org)\n\n- Premier\n- Second\n\n![](/api/media/demo-media-cour/file "La cour au printemps")',
    );
    await press(page, 'Créer la page');
    await expect(title(page)).toHaveText(`Page ${tag}`);
    await expect(page.getByLabel('Contenu')).toHaveValue(/## Horaires/);

    await page.getByRole('link', { name: 'Aperçu' }).click();
    await expectRenderedBlocks(page.getByRole('article'), 'La cour au printemps');
  });

  test('cannot publish a page that shows an image without alt text, and is led to the file', async ({ page }) => {
    await page.goto('/admin/pages/nouvelle');
    await page.getByLabel('Titre', { exact: true }).fill(`Page ${tag}`);
    await page.getByLabel('Adresse de la page').fill(tag);
    await page.getByLabel('Contenu').fill('![](/api/media/demo-media-affiche/file)');
    await press(page, 'Créer la page');
    await expect(title(page)).toHaveText(`Page ${tag}`);

    await press(page, 'Publier');
    await expect(page.getByRole('status').getByText(/^Publication impossible/)).toBeVisible();
    const link = page.getByRole('link', { name: 'Ouvrir le fichier demo-media-affiche' });
    await expect(link).toHaveAttribute('href', '/admin/mediatheque/demo-media-affiche');
  });
});

for (const [session, expected] of [
  ['lecteur', 'Votre compte n’a pas accès à l’administration'],
  ['bureau', 'Accès refusé'],
] as const) {
  test.describe(`the ${session} account`, () => {
    test.use({ storageState: SESSIONS[session] });

    test('cannot open the pages and actions', async ({ page }) => {
      for (const path of ['/admin/pages', '/admin/actions', '/admin/pages/nouvelle']) {
        await page.goto(path);
        await expect(title(page)).toHaveText(expected);
      }
    });
  });
}
