import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import { checkSettings, ConfigError, loadSettings, repositoryVersion, SITE_SETTINGS } from './config.ts';

const TOKEN = 'alpe_invented-token-for-the-tests-only';
const VALID = { SITE_URL: 'https://dev-j.example.org/', SITE_TOKEN: TOKEN };

describe('the settings of a run', () => {
  test('keeps what the run needs, addresses reduced to their origin', () => {
    assert.deepEqual(checkSettings({ ...VALID, OTHER: 'x' }, SITE_SETTINGS), {
      SITE_URL: 'https://dev-j.example.org',
      SITE_TOKEN: TOKEN,
    });
    assert.equal(checkSettings({ ...VALID, SITE_URL: 'http://localhost:4000' }, ['SITE_URL']).SITE_URL, 'http://localhost:4000');
  });

  test('names what is missing or malformed, never a value', () => {
    const values = { SITE_URL: 'http://dev-j.example.org', SITE_TOKEN: 'not-a-token-secret-value', NOCODB_URL: '' };
    assert.throws(() => checkSettings(values, [...SITE_SETTINGS, 'NOCODB_URL']), (error) => {
      assert.ok(error instanceof ConfigError);
      assert.equal(error.message, 'reprises/.env: missing: NOCODB_URL; malformed: SITE_URL, SITE_TOKEN');
      assert.ok(!error.message.includes('not-a-token-secret-value'));
      return true;
    });
  });

  test('refuses an address that would send a secret in clear, or carries more than an origin', () => {
    for (const url of ['http://dev-j.example.org', 'https://user:pass@example.org', 'https://example.org/wp', 'ftp://example.org', 'nonsense']) {
      assert.throws(() => checkSettings({ ...VALID, SITE_URL: url }, ['SITE_URL']), /malformed: SITE_URL/);
    }
  });

  test('expects the version of the API in this repository', () => {
    const { version } = JSON.parse(readFileSync(new URL('../../src/backend/package.json', import.meta.url), 'utf8')) as { version: string };
    assert.equal(repositoryVersion(), version);
    assert.match(version, /^\d+\.\d+\.\d+$/);
  });

  test('checks only what a run asks for', () => {
    assert.throws(() => checkSettings(VALID, ['SITE_URL', 'NOCODB_TOKEN']), /missing: NOCODB_TOKEN$/);
    assert.deepEqual(checkSettings({ NOCODB_BASE: 'p1a2b3' }, ['NOCODB_BASE']), { NOCODB_BASE: 'p1a2b3' });
  });

  test('reads a file without putting it in the environment', () => {
    const folder = mkdtempSync(join(tmpdir(), 'reprises-config-'));
    try {
      const file = join(folder, '.env');
      writeFileSync(file, `SITE_URL=https://dev-j.example.org\nSITE_TOKEN=${TOKEN}\n`);
      assert.equal(loadSettings(SITE_SETTINGS, pathToFileURL(file)).SITE_TOKEN, TOKEN);
      assert.equal(process.env.SITE_TOKEN, undefined);
      assert.throws(() => loadSettings(SITE_SETTINGS, pathToFileURL(join(folder, 'missing'))), /not found/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
