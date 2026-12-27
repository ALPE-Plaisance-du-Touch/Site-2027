import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

// Playwright loads the tests as CommonJS: no import.meta.
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name));
const MB = 1024 * 1024;

/** A real photo, made heavier by comments its cleaning removes: about 5 MB. */
function heavyPhoto(): Buffer {
  const photo = fixture('photo.jpg');
  const comment = Buffer.alloc(65_537, 0x20);
  comment.writeUInt16BE(0xfffe, 0);
  comment.writeUInt16BE(65_535, 2);
  const comments = Array.from({ length: 80 }, () => comment);
  // Right after the start marker, where a JPEG keeps its comments.
  return Buffer.concat([photo.subarray(0, 2), ...comments, photo.subarray(2)]);
}

/** A PDF just under the limit of 10 MB, padded with comment lines. */
function heavyPdf(): Buffer {
  const start = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n';
  const end = 'trailer << /Root 1 0 R >>\n%%EOF\n';
  const line = `%${'x'.repeat(99)}\n`;
  const lines = Math.floor((9.7 * MB - start.length - end.length) / line.length);
  return Buffer.from(start + line.repeat(lines) + end, 'latin1');
}

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Removes the files a test added, whatever it left behind. */
async function removeFiles(
  playwright: Parameters<typeof apiAs>[0],
  baseURL: string | undefined,
  tag: string,
): Promise<void> {
  const api = await apiAs(playwright, baseURL, 'editeur');
  const response = await api.get('/api/media', { params: { search: tag } });
  const { items } = (await response.json()) as { items: { id: string }[] };
  for (const { id } of items) expect((await api.delete(`/api/media/${id}`)).status()).toBe(204);
  await api.dispose();
}

for (const javaScriptEnabled of [true, false]) {
  const how = javaScriptEnabled ? 'with' : 'without';

  test.describe(`an editor ${how} JavaScript`, () => {
    test.use({ storageState: SESSIONS.editeur, javaScriptEnabled });
    // A name of its own for each test, which run side by side.
    let tag = '';

    test.beforeEach(() => {
      tag = `essai-${randomUUID().slice(0, 8)}`;
    });

    test.afterEach(async ({ playwright, baseURL }) => {
      await removeFiles(playwright, baseURL, tag);
    });

    test('adds a photo and a PDF, describes the photo and finds it again', async ({ page }) => {
      const photo = `${tag}-photo.jpg`;
      const pdf = `${tag}-programme.pdf`;
      // Filtered by its own name: files of tests running beside may vanish from an open list.
      await page.goto(`/admin/mediatheque?recherche=${tag}`);
      await expect(title(page)).toHaveText('Médiathèque');
      await page.getByLabel('Fichiers à ajouter').setInputFiles([
        { name: photo, mimeType: 'image/jpeg', buffer: heavyPhoto() },
        { name: pdf, mimeType: 'application/pdf', buffer: heavyPdf() },
      ]);
      await press(page, 'Ajouter les fichiers');
      await expect(page.getByRole('status').getByText('Fichiers ajoutés à la médiathèque')).toBeVisible();

      // The PDF, last added, is open, with what it keeps of its properties.
      await expect(page.getByRole('region', { name: pdf })).toContainText('Un document est gardé tel quel');

      await page.getByRole('link', { name: photo, exact: true }).click();
      const detail = page.getByRole('region', { name: photo });
      await expect(detail.getByText('Texte alternatif manquant')).toBeVisible();
      const caption = `Légende ${tag}`;
      await detail.getByLabel('Texte alternatif').fill('Un dégradé de couleurs');
      await detail.getByLabel('Légende').fill(caption);
      await detail.getByLabel('Crédit').fill('Une photographe');
      await detail.getByLabel('Les personnes reconnaissables ont donné leur accord').check();
      await detail.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(page.getByRole('status').getByText('Fichier enregistré')).toBeVisible();
      await expect(page.getByRole('region', { name: photo }).getByText('Texte alternatif manquant')).toHaveCount(0);
      await expect(page.getByRole('region', { name: photo }).getByLabel('Légende')).toHaveValue(caption);

      await page.goto(`/admin/mediatheque?recherche=${tag}`);
      await page.getByLabel('Nom, légende, texte alternatif ou transcription').fill(caption);
      await press(page, 'Filtrer');
      const files = page.getByRole('list', { name: 'Fichiers' }).getByRole('listitem');
      await expect(files).toHaveCount(1);
      await expect(files).toContainText(photo);

      await page.getByRole('link', { name: 'Sans texte alternatif', exact: true }).click();
      await expect(page.getByText('Aucun fichier à afficher.')).toBeVisible();

      await page.goto(`/admin/mediatheque?type=documents&recherche=${tag}`);
      await expect(page.getByRole('list', { name: 'Fichiers' }).getByRole('listitem')).toHaveText([
        new RegExp(pdf),
      ]);
    });

    test('adds a Word document and a recording, writes what the recording says and finds it again', async ({ page }) => {
      const word = `${tag}-ordre-du-jour.docx`;
      const sound = `${tag}-note.wav`;
      await page.goto(`/admin/mediatheque?recherche=${tag}`);
      await page.getByLabel('Fichiers à ajouter').setInputFiles([
        { name: word, mimeType: '', buffer: fixture('ordre-du-jour.docx') },
        { name: sound, mimeType: 'audio/wav', buffer: fixture('note.wav') },
      ]);
      await press(page, 'Ajouter les fichiers');
      await expect(page.getByRole('status').getByText('Fichiers ajoutés à la médiathèque')).toBeVisible();

      const detail = page.getByRole('region', { name: sound });
      await expect(detail).toContainText('Enregistrement sonore, WAV');
      await expect(detail.getByText('Transcription manquante')).toBeVisible();
      await detail.getByLabel('Transcription').fill('Une seule note.\n\nPersonne ne parle.');
      await detail.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(page.getByRole('status').getByText('Fichier enregistré')).toBeVisible();
      await expect(detail.getByText('Transcription manquante')).toHaveCount(0);
      await expect(detail.getByLabel('Transcription')).toHaveValue('Une seule note.\n\nPersonne ne parle.');

      const files = page.getByRole('list', { name: 'Fichiers' }).getByRole('listitem');
      await page.goto(`/admin/mediatheque?type=audio&recherche=${tag}`);
      await expect(files).toHaveText([new RegExp(sound)]);
      await page.goto(`/admin/mediatheque?type=documents&recherche=${tag}`);
      await expect(files).toHaveText([new RegExp(`${word}.*Word`)]);
    });

    test('is told next to the field that a disguised file was refused', async ({ page, playwright, baseURL }) => {
      await page.goto(`/admin/mediatheque?recherche=${tag}`);
      await expect(title(page)).toHaveText('Médiathèque');
      await page.getByLabel('Fichiers à ajouter').setInputFiles({
        name: `${tag}.jpg`,
        mimeType: 'image/jpeg',
        buffer: fixture('texte-deguise.jpg'),
      });
      await press(page, 'Ajouter les fichiers');
      await expect(page.getByLabel('Fichiers à ajouter')).toHaveAccessibleDescription(
        /ce n’est pas une image, un document ou un enregistrement sonore que le site accepte/,
      );

      const api = await apiAs(playwright, baseURL, 'editeur');
      const list = await (await api.get('/api/media', { params: { search: tag } })).json();
      expect(list.total).toBe(0);
      await api.dispose();
    });
  });
}

test.describe('an editor', () => {
  test.use({ storageState: SESSIONS.editeur });

  test('sees where a file is used, and cannot delete it', async ({ page }) => {
    await page.goto('/admin/mediatheque/demo-media-bourse');
    const detail = page.getByRole('region', { name: 'bourse-aux-vetements.jpg' });
    await expect(detail.getByRole('listitem')).toContainText(['Action : Bourse aux vêtements']);
    const remove = detail.getByRole('button', { name: 'Supprimer le fichier' });
    await expect(remove).toBeDisabled();
    await expect(remove).toHaveAccessibleDescription(/ne peut pas être supprimé/);
  });
});

for (const [session, expected] of [
  ['lecteur', 'Votre compte n’a pas accès à l’administration'],
  ['bureau', 'Accès refusé'],
] as const) {
  test.describe(`the ${session} account`, () => {
    test.use({ storageState: SESSIONS[session] });

    test('cannot open the media library', async ({ page }) => {
      await page.goto('/admin/mediatheque');
      await expect(title(page)).toHaveText(expected);
    });
  });
}
