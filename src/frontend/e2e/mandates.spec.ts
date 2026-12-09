import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Browser, Page, TestInfo } from '@playwright/test';
import { SESSIONS, apiAs, expect, signInAs, test } from './support/test';

interface Year {
  id: string;
  firstYear: number;
  status: string;
}

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const notice = (page: Page) => page.getByRole('main').getByRole('status').first();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const bureauTable = (page: Page) => page.getByRole('region', { name: /^Bureau, / });

async function follow(page: Page, name: string | RegExp, expectedTitle: string | RegExp) {
  await page.getByRole('link', { name, exact: typeof name === 'string' }).first().click();
  await expect(title(page)).toHaveText(expectedTitle);
}

/**
 * Far-off years of its own for each run of a test: runs share one database, side by side.
 * Five apart from the next run, far from the demonstration and from reference.spec.ts.
 */
function farYear(info: TestInfo, slot: number, offset = 0): number {
  const projectSlot = info.project.name === 'phone' ? 1 : 0;
  return 2030 + (slot * 2 + projectSlot) * 5 + offset;
}

/** What a test creates through the API, and removes at the end whatever happened. */
class Fixture {
  private readonly people: string[] = [];
  private readonly years: string[] = [];
  private readonly mandates: string[] = [];

  constructor(readonly api: APIRequestContext) {}

  async years_(): Promise<Year[]> {
    return (await (await this.api.get('/api/school-years?pageSize=100')).json()).items;
  }

  /** The year, created empty: what a failed run left behind is removed first. */
  async year(firstYear: number): Promise<Year> {
    const left = (await this.years_()).find((year) => year.firstYear === firstYear);
    if (left) await this.removeYear(left.id);
    const created = await this.api.post('/api/school-years', { data: { firstYear } });
    expect(created.status()).toBe(201);
    const year = (await created.json()) as Year;
    this.years.push(year.id);
    return year;
  }

  async currentYear(): Promise<Year> {
    const current = (await this.years_()).find(({ status }) => status === 'current');
    if (!current) throw new Error('The demonstration has no current year');
    return current;
  }

  async person(firstName = 'Lou'): Promise<{ id: string; name: string }> {
    const lastName = `Essai-${randomUUID().slice(0, 8)}`;
    const created = await this.api.post('/api/guardians', { data: { firstName, lastName } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    this.people.push(id);
    return { id, name: `${firstName} ${lastName}` };
  }

  async mandate(
    schoolYearId: string,
    guardianId: string,
    fields: { function: string; body?: string; displayConsent?: boolean },
  ): Promise<string> {
    const created = await this.api.post('/api/mandates', {
      data: { schoolYearId, guardianId, body: 'BUREAU', ...fields },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    this.mandates.push(id);
    return id;
  }

  private async removeYear(id: string): Promise<void> {
    const { items } = await (await this.api.get(`/api/mandates?schoolYearId=${id}`)).json();
    for (const mandate of items) await this.api.delete(`/api/mandates/${mandate.id}`);
    await this.api.delete(`/api/school-years/${id}`);
  }

  async dispose(): Promise<void> {
    for (const id of this.mandates) await this.api.delete(`/api/mandates/${id}`);
    for (const id of this.years) await this.removeYear(id);
    for (const id of this.people) await this.api.delete(`/api/guardians/${id}`);
    await this.api.dispose();
  }
}

const fixtureTest = test.extend<{ fixture: Fixture }>({
  fixture: async ({ playwright, baseURL }, run) => {
    const fixture = new Fixture(await apiAs(playwright, baseURL, 'admin'));
    await run(fixture);
    await fixture.dispose();
  },
});

/** A browser of its own, signed in as an account that a test created. */
async function signedInPage(browser: Browser, baseURL: string | undefined, address: string) {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await signInAs(page, address);
  return page;
}

for (const javaScriptEnabled of [true, false]) {
  const how = javaScriptEnabled ? 'with' : 'without';

  fixtureTest.describe(`a member of the bureau ${how} JavaScript`, () => {
    fixtureTest.use({ storageState: SESSIONS.bureau, javaScriptEnabled });

    fixtureTest('adds a mandate for a new person, then moves it up', async ({
      page,
      fixture,
    }, info) => {
      const year = await fixture.year(farYear(info, javaScriptEnabled ? 0 : 1));
      const already = await fixture.person('Dominique');
      await fixture.mandate(year.id, already.id, { function: 'PRESIDENT' });
      const lastName = `Essai-${randomUUID().slice(0, 8)}`;
      const name = `Lou ${lastName}`;

      await page.goto(`/admin/mandats?annee=${year.id}`);
      await follow(page, 'Ajouter un mandat', /^Nouveau mandat/);
      await page.getByLabel('Fonction', { exact: true }).selectOption('Trésorerie');
      await page.getByLabel('Instance').selectOption('Bureau');
      await press(page, 'Ajouter le mandat');
      await expect(page.getByLabel('Prénom')).toHaveAccessibleDescription(/Saisissez le prénom/);
      await expect(page.getByLabel('Fonction', { exact: true })).toHaveValue('TREASURER');

      await page.getByLabel('Prénom').fill('Lou');
      await page.getByLabel('Nom de famille').fill(lastName);
      await page.getByLabel('La personne accepte que son nom apparaisse sur le site').check();
      await press(page, 'Ajouter le mandat');
      await expect(notice(page)).toHaveText('Mandat ajouté');
      const row = bureauTable(page).getByRole('row', { name });
      await expect(row).toContainText('Trésorerie');
      await expect(row).toContainText('Accord donné');
      await expect(bureauTable(page).getByRole('row').nth(1)).toContainText(already.name);

      await press(page, `Monter Trésorerie, ${name}`);
      await expect(notice(page)).toHaveText('Ordre enregistré');
      await expect(bureauTable(page).getByRole('row').nth(1)).toContainText(name);

      // Created through the screen: found again to be removed with the others.
      await page.getByRole('link', { name, exact: true }).click();
      await expect(title(page)).toHaveText(name);
      await follow(page, 'Supprimer la personne', /^Supprimer/);
      await press(page, 'Supprimer définitivement');
      await expect(notice(page)).toHaveText('Personne supprimée');
    });

    fixtureTest('renews a team into the next year', async ({ page, fixture }, info) => {
      const firstYear = farYear(info, javaScriptEnabled ? 2 : 3);
      const previous = await fixture.year(firstYear);
      const next = await fixture.year(firstYear + 1);
      const people = [await fixture.person('Maxime'), await fixture.person('Noa')];
      await fixture.mandate(previous.id, people[0]!.id, {
        function: 'TREASURER',
        displayConsent: true,
      });
      await fixture.mandate(previous.id, people[1]!.id, {
        function: 'BOARD_MEMBER',
        body: 'BOARD',
        displayConsent: true,
      });

      await page.goto(`/admin/mandats?annee=${next.id}`);
      await follow(page, `Reconduire ${firstYear}-${firstYear + 1}`, /^Reconduire l’équipe/);
      for (const { name } of people) {
        await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(1);
      }
      await press(page, 'Reconduire 2 mandats');
      await expect(notice(page)).toHaveText('Équipe reconduite');
      for (const { name } of people) {
        await expect(page.getByRole('row', { name })).toContainText('Accord en attente');
      }
    });
  });
}

fixtureTest.describe('a member of the bureau', () => {
  fixtureTest.use({ storageState: SESSIONS.bureau });

  fixtureTest('deletes a person, and keeps the function without a name', async ({
    page,
    fixture,
  }, info) => {
    const year = await fixture.year(farYear(info, 4));
    const person = await fixture.person();
    await fixture.mandate(year.id, person.id, { function: 'SECRETARY' });

    await page.goto(`/admin/mandats?annee=${year.id}`);
    await follow(page, person.name, person.name);
    await follow(page, 'Supprimer la personne', /^Supprimer/);
    await expect(page.getByText('Ses fonctions restent dans l’archive, sans nom.')).toBeVisible();
    await press(page, 'Supprimer définitivement');
    await expect(notice(page)).toHaveText('Personne supprimée');

    await page.goto(`/admin/mandats?annee=${year.id}`);
    const row = bureauTable(page).getByRole('row', { name: /Personne supprimée/ });
    await expect(row).toContainText('Secrétariat');
  });
});

fixtureTest.describe('an account linked to a person of the bureau', () => {
  fixtureTest.use({ storageState: SESSIONS.admin });

  fixtureTest('opens the team screens, then loses them', async ({
    page,
    browser,
    baseURL,
    fixture,
    newAccount,
  }) => {
    const address = await newAccount('READER');
    const current = await fixture.currentYear();
    const person = await fixture.person();
    await fixture.mandate(current.id, person.id, { function: 'DEPUTY_SECRETARY' });
    const member = await signedInPage(browser, baseURL, address);
    await expect(member.getByRole('heading', { level: 1 })).toHaveText(
      'Votre compte n’a pas accès à l’administration',
    );

    await page.goto(`/admin/comptes?recherche=${address}`);
    await follow(page, 'Essai', 'Essai');
    const listed = person.name.split(' ').reverse().join(' ');
    await page.getByLabel('Personne liée').selectOption({ label: listed });
    await press(page, 'Enregistrer le lien');
    await expect(notice(page)).toHaveText('Lien avec la personne enregistré');

    // The next page of the same session.
    await member.goto('/admin/mandats');
    await expect(member.getByRole('heading', { level: 1 })).toHaveText('Équipe et mandats');

    await page.getByLabel('Personne liée').selectOption('');
    await press(page, 'Enregistrer le lien');
    await expect(notice(page)).toHaveText('Lien avec la personne enregistré');
    await member.goto('/admin/mandats');
    await expect(member.getByRole('heading', { level: 1 })).toHaveText(
      'Votre compte n’a pas accès à l’administration',
    );
    await member.context().close();
  });

  fixtureTest('is warned before ending its own mandate', async ({
    browser,
    baseURL,
    fixture,
    newAccount,
  }) => {
    const address = await newAccount('READER');
    const current = await fixture.currentYear();
    const person = await fixture.person();
    await fixture.mandate(current.id, person.id, { function: 'DEPUTY_TREASURER' });
    const { items } = await (
      await fixture.api.get(`/api/accounts?search=${encodeURIComponent(address)}`)
    ).json();
    await fixture.api.patch(`/api/accounts/${items[0].id}`, { data: { guardianId: person.id } });

    const member = await signedInPage(browser, baseURL, address);
    await member.goto('/admin/mandats');
    await member
      .getByRole('link', { name: `Mettre fin : Trésorerie adjointe, ${person.name}` })
      .click();
    await expect(member.getByText('C’est votre propre mandat')).toBeVisible();
    await member.getByRole('button', { name: 'Mettre fin maintenant' }).click();
    await expect(member.getByRole('heading', { level: 1 })).toHaveText(
      'Votre compte n’a pas accès à l’administration',
    );
    await member.context().close();
  });
});
