import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { markdownToRichContent } from '../content/markdown.js';
import { LEGAL_PAGES } from './legal-pages.js';

const draft = (slug: string) =>
  readFileSync(new URL(`../../../../docs/pages-legales/${slug}.md`, import.meta.url), 'utf8');

describe('the legal pages of the demonstration', () => {
  it.each(Object.keys(LEGAL_PAGES))('%s is the draft of docs/pages-legales', (slug) => {
    expect(LEGAL_PAGES[slug]).toBe(draft(slug));
  });

  it.each(Object.keys(LEGAL_PAGES))('%s is content the site accepts', (slug) => {
    expect(() => markdownToRichContent(LEGAL_PAGES[slug]!)).not.toThrow();
  });
});
