import { describe, expect, it } from 'vitest';
import { calendar, escapeText, foldLine, type CalendarEvent } from './icalendar.js';

const SITE = 'https://alpe.example';
const NOW = new Date('2027-01-10T08:00:00Z');

const event = (fields: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Assemblée générale',
  slug: 'assemblee-generale',
  allDay: false,
  startsAt: new Date('2027-03-14T19:00:00Z'),
  endsAt: new Date('2027-03-14T21:00:00Z'),
  statusNote: null,
  updatedAt: new Date('2027-01-02T10:00:00Z'),
  place: null,
  ...fields,
});

const linesOf = (text: string) => text.split('\r\n');
/** The lines as written before folding. */
const unfolded = (text: string) => linesOf(text.replace(/\r\n /g, ''));

describe('iCalendar', () => {
  it('escapes backslashes, semicolons, commas and line breaks', () => {
    expect(escapeText('a\\b; c, d\ne')).toBe('a\\\\b\\; c\\, d\\ne');
  });

  it('folds a line at 75 octets without cutting a character', () => {
    const line = `SUMMARY:${'é'.repeat(100)}`;
    const folded = linesOf(foldLine(line));

    expect(folded.length).toBeGreaterThan(1);
    for (const part of folded) expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    expect(folded.slice(1).every((part) => part.startsWith(' '))).toBe(true);
    expect(folded.map((part, index) => (index === 0 ? part : part.slice(1))).join('')).toBe(line);
  });

  it('ends every line with CRLF and wraps the events in a calendar', () => {
    const text = calendar([event()], { siteUrl: SITE, name: 'Agenda', now: NOW });

    expect(text.endsWith('\r\n')).toBe(true);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    const lines = linesOf(text);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
  });

  it('gives a timed event its instants in UTC, a stable identifier and its page', () => {
    const lines = unfolded(calendar([event({ statusNote: 'Complet, désolé' })], { siteUrl: SITE, name: 'Agenda', now: NOW }));

    expect(lines).toEqual(
      expect.arrayContaining([
        'UID:e1@alpe.example',
        'DTSTAMP:20270110T080000Z',
        'DTSTART:20270314T190000Z',
        'DTEND:20270314T210000Z',
        'SUMMARY:Assemblée générale',
        'URL:https://alpe.example/agenda/assemblee-generale',
        'DESCRIPTION:Complet\\, désolé\\nhttps://alpe.example/agenda/assemblee-generale',
      ]),
    );
  });

  it('gives an all-day event its days in Paris, the end being the day after the last', () => {
    // Midnight in Paris, in winter: 23:00 UTC the day before.
    const lines = linesOf(
      calendar(
        [
          event({
            allDay: true,
            startsAt: new Date('2027-03-26T23:00:00Z'),
            endsAt: new Date('2027-03-28T22:00:00Z'),
            place: { name: 'Espace Monestié', postalAddress: '1 rue des Écoles, Plaisance' },
          }),
        ],
        { siteUrl: SITE, name: 'Agenda', now: NOW },
      ),
    );

    expect(lines).toContain('DTSTART;VALUE=DATE:20270327');
    expect(lines).toContain('DTEND;VALUE=DATE:20270329');
    expect(lines).toContain('LOCATION:Espace Monestié\\, 1 rue des Écoles\\, Plaisance');
  });

  it('lasts one day when an all-day event has no end', () => {
    const lines = linesOf(
      calendar([event({ allDay: true, startsAt: new Date('2027-06-19T22:00:00Z'), endsAt: null })], {
        siteUrl: SITE,
        name: 'Agenda',
        now: NOW,
      }),
    );

    expect(lines).toContain('DTSTART;VALUE=DATE:20270620');
    expect(lines).toContain('DTEND;VALUE=DATE:20270621');
  });
});
