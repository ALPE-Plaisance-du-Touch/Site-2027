import { describe, expect, it } from 'vitest';
import { parisMidnight, schoolYearOf, shownDates, storedDates } from './events.js';

describe('the dates of an event', () => {
  it('start an all-day event at midnight in Paris, in winter and in summer', () => {
    expect(parisMidnight('2027-01-15').toISOString()).toBe('2027-01-14T23:00:00.000Z');
    expect(parisMidnight('2027-07-15').toISOString()).toBe('2027-07-14T22:00:00.000Z');
    // The night the clocks go forward.
    expect(parisMidnight('2027-03-28').toISOString()).toBe('2027-03-27T23:00:00.000Z');
  });

  it('keep an all-day event until the end of its last day', () => {
    const stored = storedDates({ allDay: true, startsAt: '2027-03-27', endsAt: '2027-03-28' });
    expect(stored.endsAt?.toISOString()).toBe('2027-03-28T22:00:00.000Z');
    expect(shownDates(stored)).toEqual({ allDay: true, startsAt: '2027-03-27', endsAt: '2027-03-28' });
  });

  it('give an all-day event of one day that day as its last', () => {
    const stored = storedDates({ allDay: true, startsAt: '2027-10-30', endsAt: null });
    expect(shownDates(stored)).toEqual({ allDay: true, startsAt: '2027-10-30', endsAt: '2027-10-30' });
  });

  it('belong to the school year of their start in Paris', () => {
    expect(schoolYearOf(new Date('2027-08-31T21:59:00Z'))).toBe('2026-2027');
    expect(schoolYearOf(new Date('2027-08-31T22:00:00Z'))).toBe('2027-2028');
  });
});
