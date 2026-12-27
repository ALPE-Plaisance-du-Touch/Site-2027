import { defineConfig, devices } from '@playwright/test';

// Ports and a database of their own: a run disturbs neither the development servers nor their data.
const SITE_PORT = 3100;
const API_PORT = 4100;
const SITE_URL = `http://localhost:${SITE_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;

// The services of docker-compose.local.yml, started with `pnpm db:up`.
const DATABASE_URL = 'postgresql://alpe:alpe@127.0.0.1:5433/alpe_e2e';
const SMTP_PORT = '1026';

const SERVER_TIMEOUT_MS = 180_000;

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: isCi,
  // A test that only passes at the second attempt is a fault to fix, not to hide.
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: SITE_URL,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: 'accounts.setup.ts' },
    {
      name: 'desktop',
      testMatch: [
        'sign-in.spec.ts',
        'administration.spec.ts',
        'reference.spec.ts',
        'mandates.spec.ts',
        'media.spec.ts',
        'content.spec.ts',
        'news-agenda.spec.ts',
        'messages.spec.ts',
        'site.spec.ts',
        'layout.spec.ts',
        'public-pages.spec.ts',
        'contact.spec.ts',
        'families.spec.ts',
        'memberships.spec.ts',
        'helloasso.spec.ts',
        'duplicates.spec.ts',
        'elections.spec.ts',
        'attendance-archive.spec.ts',
        'my-account.spec.ts',
        'my-family.spec.ts',
        'seo.spec.ts',
        'redirects.spec.ts',
        'public-reads.spec.ts',
      ],
      use: devices['Desktop Chrome'],
      dependencies: ['setup'],
    },
    {
      name: 'phone',
      testMatch: [
        'sign-in.spec.ts',
        'administration.spec.ts',
        'reference.spec.ts',
        'mandates.spec.ts',
        'media.spec.ts',
        'content.spec.ts',
        'news-agenda.spec.ts',
        'messages.spec.ts',
        'site.spec.ts',
        'public-pages.spec.ts',
        'contact.spec.ts',
        'families.spec.ts',
        'memberships.spec.ts',
        'helloasso.spec.ts',
        'duplicates.spec.ts',
        'elections.spec.ts',
        'attendance-archive.spec.ts',
        'my-account.spec.ts',
        'my-family.spec.ts',
        'redirects.spec.ts',
      ],
      use: devices['Pixel 7'],
      dependencies: ['setup'],
    },
    {
      name: 'accessibility',
      testMatch: 'accessibility.spec.ts',
      use: devices['Desktop Chrome'],
      dependencies: ['setup'],
    },
    // On its own (`pnpm test:performance`): other tests running beside it would spoil the measures.
    { name: 'performance', testMatch: 'performance.spec.ts', use: devices['Desktop Chrome'] },
  ],
  // The production builds: the security policy and the weight of pages differ in development.
  webServer: [
    {
      name: 'API',
      command: 'pnpm build && pnpm db:deploy && pnpm db:demo && pnpm start',
      cwd: '../backend',
      url: `${API_URL}/api/ready`,
      timeout: SERVER_TIMEOUT_MS,
      env: {
        NODE_ENV: 'production',
        PORT: String(API_PORT),
        LOG_LEVEL: 'warn',
        DATABASE_URL,
        PUBLIC_SITE_URL: SITE_URL,
        // Every visitor of a run has the same address. The limits have their own backend tests.
        RATE_LIMIT_MAX: '100000',
        // As deployed: the site's server is the one proxy whose X-Forwarded-For counts.
        TRUST_PROXY_HOPS: '1',
        AUTH_SECRET: 'browser-tests-only-never-deployed-anywhere',
        GOOGLE_CLIENT_ID: '',
        GOOGLE_CLIENT_SECRET: '',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT,
        SMTP_USER: '',
        SMTP_PASSWORD: '',
        MAIL_FROM: 'ALPE <test@example.org>',
        DEMO_DATA: 'true',
      },
    },
    {
      name: 'Site',
      command: `pnpm build && pnpm start --port ${SITE_PORT}`,
      url: `${SITE_URL}/robots.txt`,
      timeout: SERVER_TIMEOUT_MS,
      env: { BACKEND_URL: API_URL, BASE_URL: SITE_URL, ALLOW_INDEXING: 'false' },
    },
  ],
});
