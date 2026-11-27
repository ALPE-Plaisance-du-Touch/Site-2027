// Fails when src/styles/tokens.css drifts from the design system copy at the repository root.
// The frontend keeps its own copy so that it builds from its folder alone (Docker context).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../../design-system/tokens.css', import.meta.url));
const copy = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));

if (!existsSync(source)) {
  console.log('check-tokens: design system not available here, skipping.');
  process.exit(0);
}

const normalize = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

if (normalize(source) !== normalize(copy)) {
  console.error(
    'check-tokens: src/styles/tokens.css differs from design-system/tokens.css.\n' +
      'Copy the design system file over it; never edit the copy by hand.',
  );
  process.exit(1);
}
console.log('check-tokens: tokens are in sync with the design system.');
