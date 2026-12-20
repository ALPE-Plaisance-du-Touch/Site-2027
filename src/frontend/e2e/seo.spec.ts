import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

/** One of each public template, with its canonical address. */
const TEMPLATES = [
  '/',
  '/association',
  '/association/equipe',
  '/actions',
  '/actions/bourse-aux-vetements',
  '/etablissements',
  '/etablissements/jules-verne',
  '/actualites',
  '/actualites/bourse-automne',
  '/agenda',
  '/agenda/bourse-printemps',
  '/adhesion',
  '/contact',
];

const meta = (page: Page, attribute: 'name' | 'property', key: string) =>
  page.locator(`meta[${attribute}="${key}"]`).getAttribute('content');

/** The structured data of the page, and whether each block carries the request's nonce. */
async function jsonLd(page: Page): Promise<{ type: string; hasNonce: boolean; data: Record<string, unknown> }[]> {
  return page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    (scripts as HTMLScriptElement[]).map((script) => {
      const data = JSON.parse(script.textContent ?? '{}') as Record<string, unknown>;
      // Browsers hide the attribute once read; the property keeps it.
      return { type: String(data['@type']), hasNonce: script.nonce.length > 0, data };
    }),
  );
}

test.describe('search engines and sharing', () => {
  test('every template has its own title, description, canonical address and share image', async ({ page }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const path of TEMPLATES) {
      await page.goto(path);
      const title = await page.title();
      expect(titles.has(title), `${path}: title ${title} already used`).toBe(false);
      titles.add(title);

      const description = await meta(page, 'name', 'description');
      expect(description, `${path}: description`).toBeTruthy();
      descriptions.add(description ?? '');

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(new URL(canonical ?? '').pathname, `${path}: canonical`).toBe(path);
      expect(await meta(page, 'property', 'og:title'), `${path}: og:title`).toBeTruthy();
      expect(await meta(page, 'property', 'og:image'), `${path}: og:image`).toMatch(/^https?:\/\//);
      // Every environment but production tells crawlers to stay away.
      expect(await meta(page, 'name', 'robots'), `${path}: robots`).toContain('noindex');
    }
    expect(descriptions.size).toBeGreaterThan(TEMPLATES.length / 2);
  });

  test('an article shares its cover image', async ({ page }) => {
    await page.goto('/actualites/bourse-automne');
    expect(await meta(page, 'property', 'og:image')).toMatch(/\/api\/media\/demo-media-bourse\//);
    expect(await meta(page, 'property', 'og:type')).toBe('article');
  });

  test('structured data validates and carries the nonce', async ({ page }) => {
    const expected: [string, string[]][] = [
      ['/', ['Organization']],
      ['/association/informations-pratiques', ['BreadcrumbList']],
      ['/actualites/bourse-automne', ['Article', 'BreadcrumbList']],
      ['/agenda/bourse-printemps', ['Event', 'BreadcrumbList']],
    ];
    for (const [path, types] of expected) {
      await page.goto(path);
      const blocks = await jsonLd(page);
      expect(blocks.map(({ type }) => type).sort(), path).toEqual(types.sort());
      expect(blocks.every(({ hasNonce }) => hasNonce), `${path}: nonce`).toBe(true);
      for (const { data } of blocks) expect(data['@context']).toBe('https://schema.org');
    }

    await page.goto('/association/informations-pratiques');
    const [breadcrumb] = (await jsonLd(page)).filter(({ type }) => type === 'BreadcrumbList');
    expect(breadcrumb?.data.itemListElement).toEqual([
      expect.objectContaining({ position: 1, name: 'Accueil' }),
      expect.objectContaining({ position: 2, name: 'L’association', item: expect.stringMatching(/\/association$/) }),
      { '@type': 'ListItem', position: 3, name: 'Informations pratiques' },
    ]);

    await page.goto('/agenda/bourse-printemps');
    const [event] = (await jsonLd(page)).filter(({ type }) => type === 'Event');
    expect(event?.data).toMatchObject({
      name: 'Bourse aux vêtements de printemps',
      location: { '@type': 'Place', name: 'Espace Monestié' },
    });
  });

  test('the sitemap lists the published contents only', async ({ request }) => {
    const response = await request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    const xml = await response.text();
    for (const path of ['/association/informations-pratiques', '/actions/bourse-aux-vetements', '/actualites/rentree', '/agenda/bourse-printemps', '/etablissements/jules-verne']) {
      expect(xml, path).toContain(`${path}</loc>`);
    }
    // A draft action and an internal event.
    expect(xml).not.toContain('/actions/forum-des-metiers<');
    expect(xml).not.toContain('/agenda/reunion-bureau<');
    expect(xml).toContain('<lastmod>');
  });

  test('robots.txt keeps every crawler away outside production', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toMatch(/Disallow: \/\s*$/m);
  });

  test('security.txt says where to report a flaw, as RFC 9116 asks', async ({ request, baseURL }) => {
    const response = await request.get('/.well-known/security.txt', { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/^text\/plain/);
    const fields = Object.fromEntries(
      (await response.text())
        .trim()
        .split('\n')
        .map((line) => line.split(/: (.*)/s, 2) as [string, string]),
    );
    const site = new URL(baseURL!).origin;
    expect(fields.Contact).toBe(`${site}/contact`);
    expect(fields.Canonical).toBe(`${site}/.well-known/security.txt`);
    expect(fields.Policy).toBe(`${site}/mentions-legales`);
    expect(fields['Preferred-Languages']).toContain('fr');
    const expires = Date.parse(fields.Expires ?? '');
    expect(expires).toBeGreaterThan(Date.now());
    expect(expires).toBeLessThanOrEqual(Date.now() + 366 * 24 * 60 * 60 * 1000);
  });
});
