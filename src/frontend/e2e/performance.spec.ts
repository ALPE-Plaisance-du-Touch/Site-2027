import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

// Three runs of each public template.
const TIMEOUT_MS = 900_000;

const cli = join(dirname(createRequire(__filename).resolve('@lhci/cli/package.json')), 'src/cli.js');

// GitHub's runners forbid Chrome's sandbox. It only opens our own pages there.
const COLLECT_OPTIONS = process.env.CI ? ['--settings.chromeFlags=--no-sandbox'] : [];

/**
 * Runs Lighthouse CI here to reuse the servers and the browser of the other tests. The pages and
 * the limits are in lighthouserc.json, the reports in lighthouse-report/.
 */
test('the public pages meet their performance budget', () => {
  test.setTimeout(TIMEOUT_MS);
  const steps = [['collect', ...COLLECT_OPTIONS], ['assert'], ['upload']];
  for (const step of steps) {
    const { status } = spawnSync(process.execPath, [cli, ...step], {
      stdio: 'inherit',
      env: { ...process.env, CHROME_PATH: chromium.executablePath() },
    });
    // Soft: the reports are most useful when a limit is exceeded.
    expect.soft(status, `lhci ${step[0]}`).toBe(0);
  }
});
