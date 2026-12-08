import { describe, expect, it } from 'vitest';
import { currentFirstYear, labelOfYear, statusOfYear } from './school-years.js';

// Midnight in Paris on 1 September 2027: the clocks are two hours ahead of UTC.
const LAST_SECOND = new Date('2027-08-31T21:59:59Z');
const FIRST_SECOND = new Date('2027-08-31T22:00:00Z');

const YEARS = [2024, 2025, 2026, 2027, 2028];

describe('the status of a school year', () => {
  it('changes at midnight in Paris on 1 September', () => {
    const statusesAt = (now: Date) => YEARS.map((year) => statusOfYear(year, now));

    expect(statusesAt(LAST_SECOND)).toEqual([
      'archived',
      'previous',
      'current',
      'upcoming',
      'upcoming',
    ]);
    expect(statusesAt(FIRST_SECOND)).toEqual([
      'archived',
      'archived',
      'previous',
      'current',
      'upcoming',
    ]);
  });

  it('does not change with the calendar year', () => {
    expect(currentFirstYear(new Date('2026-12-31T22:59:59Z'))).toBe(2026);
    expect(currentFirstYear(new Date('2026-12-31T23:00:00Z'))).toBe(2026);
  });
});

it('names a school year after its two calendar years', () => {
  expect(labelOfYear(2026)).toBe('2026-2027');
});
