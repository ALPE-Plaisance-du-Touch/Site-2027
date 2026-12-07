// Fails when the two apps do not carry the same X.Y.Z version.
// Policy: "Promotions, versions et tags" in docs/architecture.md.
import { readFileSync } from 'node:fs';

const APPS = ['backend', 'frontend'];
const RELEASE_VERSION = /^\d+\.\d+\.\d+$/;

const versions = APPS.map((app) => {
  const file = new URL(`../src/${app}/package.json`, import.meta.url);
  return { app, version: JSON.parse(readFileSync(file, 'utf8')).version };
});
const summary = versions.map(({ app, version }) => `${app} ${version}`).join(', ');

if (versions.some(({ version }) => !RELEASE_VERSION.test(version))) {
  console.error(`check-versions: expected X.Y.Z without a suffix, got ${summary}.`);
  process.exit(1);
}
if (new Set(versions.map(({ version }) => version)).size > 1) {
  console.error(`check-versions: both apps must carry the same version, got ${summary}.`);
  process.exit(1);
}
console.log(`check-versions: both apps are at ${versions[0].version}.`);
