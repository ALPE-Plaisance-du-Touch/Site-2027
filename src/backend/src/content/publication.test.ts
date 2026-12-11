import { describe, expect, it } from 'vitest';
import { statusOf } from './publication.js';

describe('the publication status', () => {
  const now = new Date('2027-03-10T09:00:00Z');

  it('is a draft until published', () => {
    expect(statusOf({ state: 'DRAFT', publishedAt: null }, now)).toBe('DRAFT');
    expect(statusOf({ state: 'DRAFT', publishedAt: new Date('2027-03-01') }, now)).toBe('DRAFT');
  });

  it('is scheduled while the date of a published content is to come', () => {
    expect(statusOf({ state: 'PUBLISHED', publishedAt: new Date('2027-03-10T09:00:01Z') }, now)).toBe('SCHEDULED');
    expect(statusOf({ state: 'PUBLISHED', publishedAt: now }, now)).toBe('PUBLISHED');
    expect(statusOf({ state: 'PUBLISHED', publishedAt: new Date('2026-09-01') }, now)).toBe('PUBLISHED');
  });
});
