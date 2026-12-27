import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { SESSIONS, apiAs, expect, test } from './support/test';

const LONG_ADDRESS = `https://www.example.org/${'une-adresse-sans-la-moindre-coupure-'.repeat(4)}fin.html`;

/** The fields of a same row whose controls do not start at the same height, in pixels. */
function misaligned(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const faults: string[] = [];
    for (const grid of document.querySelectorAll('form .grid')) {
      const fields = [...grid.children].flatMap((field) => {
        const label = field.querySelector(':scope > label');
        const control = field.querySelector('input, select, textarea');
        if (!label || !control) return [];
        return [{ name: label.textContent, row: field.getBoundingClientRect().top, top: control.getBoundingClientRect().top }];
      });
      for (const field of fields) {
        const first = fields.find(({ row }) => Math.abs(row - field.row) < 1);
        if (first && Math.abs(first.top - field.top) > 1) faults.push(`${first.name} / ${field.name}: ${field.top - first.top}`);
      }
    }
    return faults;
  });
}

test.describe('fields side by side', () => {
  test.use({ storageState: SESSIONS.admin });

  for (const path of ['/contact', '/admin/agenda/nouveau', '/admin/familles/nouvelle', '/admin/actions/nouvelle', '/admin/reglages', '/admin/etablissements/nouveau', '/admin/mandats/nouveau', '/admin/comptes/nouveau']) {
    test(`start at the same height on ${path}`, async ({ page }) => {
      for (const width of [768, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await expect(page.locator('form .grid label').first()).toBeVisible();
        expect(await misaligned(page), `${width} px`).toEqual([]);
      }
    });
  }

  test('stay aligned when one of them is refused', async ({ page }) => {
    await page.goto('/contact');
    await page.getByLabel('Votre nom').fill('Camille');
    await page.getByLabel('Votre adresse e-mail').fill('pas-une-adresse');
    await page.getByRole('button', { name: 'Envoyer le message' }).click();
    await expect(page.getByLabel('Votre adresse e-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(await misaligned(page)).toEqual([]);
  });
});

test.describe('filters of the administration', () => {
  test.use({ storageState: SESSIONS.admin });

  for (const path of ['/admin/familles', '/admin/familles?recherche=a', '/admin/adhesions/nouvelle', '/admin/comptes', '/admin/mediatheque']) {
    test(`line the button up with the field on ${path}`, async ({ page }) => {
      for (const width of [768, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const filters = page.getByRole('search');
        const field = await filters.locator('input:not([type=hidden]), select').last().boundingBox();
        const button = await filters.getByRole('button', { name: 'Filtrer' }).boundingBox();
        if (!field || !button) throw new Error('The filters are not displayed.');
        // On a narrow screen the button may go to a line of its own.
        if (button.x < field.x + field.width) continue;
        const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
        expect(Math.abs(middle(button) - middle(field)), `${width} px`).toBeLessThan(1);
      }
    });
  }
});

/** The cells of a same row whose contents are not centred on the same line, in pixels. */
function offCentre(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const middle = (cell: Element) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      const { top, height } = range.getBoundingClientRect();
      return top + height / 2;
    };
    return [...document.querySelectorAll('tbody tr')].flatMap((row) => {
      const [first, ...others] = [...row.children].map(middle);
      return others
        .filter((each) => Math.abs(each - (first ?? each)) > 2)
        .map((each) => `${row.textContent}: ${each - (first ?? each)}`);
    });
  });
}

test.describe('tables of the administration', () => {
  test.use({ storageState: SESSIONS.admin });

  for (const path of ['/admin/mandats', '/admin/adhesions', '/admin/pages', '/admin/actions', '/admin/helloasso']) {
    test(`centre the cells of a row on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('tbody tr').first()).toBeVisible();
      expect(await offCentre(page)).toEqual([]);
    });
  }

  test('give the bureau and the board the same columns', async ({ page }) => {
    for (const width of [1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/mandats');
      await expect(page.getByRole('table').nth(1)).toBeVisible();
      const [bureau, board] = await page.evaluate(() =>
        [...document.querySelectorAll('table')]
          .slice(0, 2)
          .map((table) => [...table.querySelectorAll('thead th')].map((cell) => Math.round(cell.getBoundingClientRect().left))),
      );
      expect(board, `${width} px`).toEqual(bureau);
    }
  });
});

test.describe('records and forms of the administration', () => {
  test.use({ storageState: SESSIONS.admin });

  for (const path of [
    '/admin/reglages',
    '/admin/familles/nouvelle',
    '/admin/etablissements/nouveau',
    '/admin/redirections/nouvelle',
    '/admin/mandats/demo-dominique-2026',
    '/admin/mandats/personnes/demo-dominique',
    '/admin/elections/demo-liste-daudet',
    '/admin/messages/demo-message-1',
    '/admin/mediatheque/demo-media-son',
  ]) {
    test(`fill the width of a large screen on ${path}`, async ({ page }) => {
      for (const width of [1280, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const unused = await page.locator('main').evaluate((main) => {
          const right = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
          const blocks = [...main.querySelectorAll('section, article')].map((block) => block.getBoundingClientRect().right);
          return right - Math.max(...blocks);
        });
        expect(Math.abs(unused), `${width} px`).toBeLessThan(1);
      }
    });
  }

  test('put the panels of a family side by side, one below the other on a small screen', async ({ page }) => {
    const top = async (name: RegExp) => (await page.getByRole('heading', { level: 2, name }).first().boundingBox())?.y ?? NaN;
    for (const width of [1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/familles/demo-famille-demo');
      expect(await top(/^Parent 1/), `${width} px`).toBe(await top(/^Enfants/));
    }
    for (const width of [320, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await top(/^Enfants/), `${width} px`).toBeGreaterThan(await top(/^Parent 1/));
    }
  });
});

test.describe('the explanation of the proposed changes', () => {
  test.use({ storageState: SESSIONS.admin });

  test('uses the width of its box', async ({ page }) => {
    for (const width of [320, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/modifications');
      const text = page.getByText('À chaque adhésion HelloAsso');
      await expect(text).toBeVisible();
      const unused = await text.evaluate((paragraph) => {
        const box = paragraph.closest('[id]')!;
        const { paddingLeft, paddingRight } = getComputedStyle(box);
        return box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - paragraph.parentElement!.getBoundingClientRect().width;
      });
      expect(Math.abs(unused), `${width} px`).toBeLessThan(1);
    }
  });
});

test.describe('contact messages', () => {
  test.use({ storageState: SESSIONS.admin });

  test('give the open message more room than the list', async ({ page }) => {
    for (const width of [1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/messages?message=demo-message-1');
      const list = await page.getByRole('list', { name: 'Messages à traiter' }).boundingBox();
      const message = await page.getByRole('article', { name: /^Message de/ }).boundingBox();
      expect(message?.y, `${width} px`).toBe(list?.y);
      expect(message?.width ?? 0, `${width} px`).toBeGreaterThan(1.5 * (list?.width ?? Infinity));
    }
  });
});

test.describe('the media library', () => {
  test.use({ storageState: SESSIONS.admin });

  test('shows six files per row on a computer, four beside an open file', async ({ page }) => {
    const columns = () =>
      page.getByRole('list', { name: 'Fichiers' }).evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length);
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin/mediatheque');
      expect(await columns(), `${width} px`).toBe(6);
      await page.goto('/admin/mediatheque?fichier=demo-media-bourse');
      expect(await columns(), `${width} px, a file open`).toBe(4);
    }
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/admin/mediatheque');
    expect(await columns(), 'phone').toBe(2);
    // A portrait and a landscape image are framed alike.
    const ratios = await page
      .getByRole('list', { name: 'Fichiers' })
      .getByRole('presentation', { includeHidden: true })
      .evaluateAll((images) => images.map((image) => image.clientWidth / image.clientHeight));
    expect(ratios.length).toBeGreaterThan(1);
    for (const ratio of ratios) expect(ratio).toBeCloseTo(4 / 3, 1);
  });
});

test('a news item with a long address fits a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  const api = await apiAs(playwright, baseURL, 'admin');
  const slug = `essai-${randomUUID()}`;
  const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: LONG_ADDRESS }] }] };
  const created = await api.post('/api/news', { data: { title: `Essai ${slug}`, slug, lead: 'Un essai.', body } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  try {
    expect((await api.post(`/api/news/${id}/publish`, { data: {} })).ok()).toBe(true);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`/actualites/${slug}`);
    await expect(page.getByText(LONG_ADDRESS)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await api.delete(`/api/news/${id}`);
    await api.dispose();
  }
});

test('tells a visitor beyond the limit to wait, with a 429 and a way back to the site', async ({ page }) => {
  const response = await page.goto('/trop-de-demandes');
  expect(response?.status()).toBe(429);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trop de demandes');
  await expect(page.getByRole('link', { name: 'Accueil du site' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Accueil de l’administration' })).toHaveCount(0);
});
