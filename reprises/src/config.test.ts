import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { checkSettings, ConfigError, loadSettings, SITE_SETTINGS } from './config.ts';

const TOKEN = 'alpe_invented-token-for-the-tests-only';
const VALID = { SITE_URL: 'https://dev-j.example.org/', SITE_TOKEN: TOKEN, SITE_VERSION: '0.5.0' };

describe('the settings of a run', () => {
  test('keeps what the run needs, addresses reduced to their origin', () => {
    assert.deepEqual(checkSettings({ ...VALID, OTHER: 'x' }, SITE_SETTINGS), {
      SITE_URL: 'https://dev-j.example.org',
      SITE_TOKEN: TOKEN,
      SITE_VERSION: '0.5.0',
    });
    assert.equal(checkSettings({ ...VALID, SITE_URL: 'http://localhost:4000' }, ['SITE_URL']).SITE_URL, 'http://localhost:4000');
  });

  test('names what is missing or malformed, never a value', () => {
    const values = { SITE_URL: 'http://dev-j.example.org', SITE_TOKEN: 'not-a-token-secret-value', SITE_VERSION: '' };
    assert.throws(() => checkSettings(values, SITE_SETTINGS), (error) => {
      assert.ok(error instanceof ConfigError);
      assert.equal(error.message, 'reprises/.env: missing: SITE_VERSION; malformed: SITE_URL, SITE_TOKEN');
      assert.ok(!error.message.includes('not-a-token-secret-value'));
      return true;
    });
  });

  test('refuses an address that would send a secret in clear, or carries more than an origin', () => {
    for (const url of ['http://dev-j.example.org', 'https://user:pass@example.org', 'https://example.org/wp', 'ftp://example.org', 'nonsense']) {
      assert.throws(() => checkSettings({ ...VALID, SITE_URL: url }, ['SITE_URL']), /malformed: SITE_URL/);
    }
  });

  test('checks only what a run asks for', () => {
    assert.throws(() => checkSettings(VALID, ['SITE_URL', 'NOCODB_TOKEN']), /missing: NOCODB_TOKEN$/);
    assert.deepEqual(
      checkSettings({ WORDPRESS_USER: 'lecteur', WORDPRESS_APP_PASSWORD: 'abcd EFGH 1234 ijkl MNOP 5678' }, ['WORDPRESS_USER', 'WORDPRESS_APP_PASSWORD']),
      { WORDPRESS_USER: 'lecteur', WORDPRESS_APP_PASSWORD: 'abcd EFGH 1234 ijkl MNOP 5678' },
    );
  });

  test('reads a file without putting it in the environment', () => {
    const folder = mkdtempSync(join(tmpdir(), 'reprises-config-'));
    try {
      const file = join(folder, '.env');
      writeFileSync(file, `SITE_URL=https://dev-j.example.org\nSITE_TOKEN=${TOKEN}\nSITE_VERSION=0.5.0\n`);
      assert.equal(loadSettings(SITE_SETTINGS, pathToFileURL(file)).SITE_TOKEN, TOKEN);
      assert.equal(process.env.SITE_TOKEN, undefined);
      assert.throws(() => loadSettings(SITE_SETTINGS, pathToFileURL(join(folder, 'missing'))), /not found/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
