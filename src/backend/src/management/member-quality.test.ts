import { describe, expect, it } from 'vitest';
import { familyPath, isRenewalOpen, memberQuality } from './member-quality.js';

// Noon in Paris, whatever the time zone of the machine running the tests.
const on = (day: string) => new Date(`${day}T10:00:00Z`);

describe('member quality', () => {
  it('follows a family that joined for 2025-2026 only through the start of the next year', () => {
    const years = [2025];
    expect(memberQuality(years, on('2026-06-15'))).toBe('MEMBER');
    expect(memberQuality(years, on('2026-08-15'))).toBe('MEMBER');
    expect(memberQuality(years, on('2026-09-15'))).toBe('TO_RENEW');
    expect(memberQuality(years, on('2026-10-15'))).toBe('NON_MEMBER');
  });

  it('makes a member all summer of a family that joined in July for the next year', () => {
    const years = [2026];
    expect(memberQuality(years, on('2026-06-15'))).toBe('NON_MEMBER');
    expect(memberQuality(years, on('2026-07-15'))).toBe('MEMBER');
    expect(memberQuality(years, on('2026-08-15'))).toBe('MEMBER');
    expect(memberQuality(years, on('2026-09-15'))).toBe('MEMBER');
    expect(memberQuality(years, on('2027-06-30'))).toBe('MEMBER');
  });

  it('turns on midnight in Paris, not in UTC', () => {
    // 30 September at 23:30 in Paris, 1 October in UTC... and the reverse at the turn of September.
    expect(memberQuality([2025], new Date('2026-09-30T21:30:00Z'))).toBe('TO_RENEW');
    expect(memberQuality([2025], new Date('2026-09-30T22:30:00Z'))).toBe('NON_MEMBER');
    expect(memberQuality([2025], new Date('2026-08-31T21:30:00Z'))).toBe('MEMBER');
    expect(memberQuality([2025], new Date('2026-08-31T22:30:00Z'))).toBe('TO_RENEW');
  });

  it('is not a member without a membership of these years', () => {
    expect(memberQuality([], on('2026-09-15'))).toBe('NON_MEMBER');
    expect(memberQuality([2023, 2024], on('2026-09-15'))).toBe('NON_MEMBER');
  });
});

describe('family path', () => {
  it('names how a family came to a year', () => {
    expect(familyPath([2026], 2026)).toBe('NEW');
    expect(familyPath([2025, 2026], 2026)).toBe('REJOINED');
    expect(familyPath([2023, 2026], 2026)).toBe('RETURNING');
    expect(familyPath([2025], 2026)).toBe('NOT_REJOINED');
    expect(familyPath([2023], 2026)).toBe('FORMER');
    expect(familyPath([], 2026)).toBeNull();
  });

  it('ignores the years after', () => {
    expect(familyPath([2026, 2027], 2026)).toBe('NEW');
  });
});

describe('renewal period', () => {
  it('lasts from July to the end of September of the year joined', () => {
    expect(isRenewalOpen(2026, on('2026-07-15'))).toBe(true);
    expect(isRenewalOpen(2026, on('2026-09-30'))).toBe(true);
    expect(isRenewalOpen(2026, on('2026-10-01'))).toBe(false);
    expect(isRenewalOpen(2026, on('2027-03-01'))).toBe(false);
  });
});
