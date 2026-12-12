/**
 * The public agenda as iCalendar (RFC 5545), for calendar applications to subscribe to. Every
 * line ends in CRLF and is folded at 75 octets; texts are escaped.
 */

import { parisDay } from './events.js';

const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;
const DAY_MS = 86_400_000;

export interface CalendarEvent {
  id: string;
  title: string;
  slug: string;
  allDay: boolean;
  /** All day: midnight in Paris of its first day. */
  startsAt: Date;
  /** All day: midnight in Paris after its last day. Null: over when it starts. */
  endsAt: Date | null;
  statusNote: string | null;
  updatedAt: Date;
  place: { name: string; postalAddress: string } | null;
}

/** Backslashes, semicolons, commas and line breaks, as a TEXT value needs them. */
export function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Cuts a line every 75 octets, never inside a character; each following part starts with a space. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character, 'utf8');
    // The leading space of a continuation counts in its 75 octets.
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (octets + size > limit) {
      parts.push(current);
      current = '';
      octets = 0;
    }
    current += character;
    octets += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

/** 20270314T190000Z */
const utc = (instant: Date) => instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** 20270314 */
const date = (day: string) => day.replace(/-/g, '');

function datesOf({ allDay, startsAt, endsAt }: CalendarEvent): string[] {
  if (allDay) {
    // DTEND of a date is exclusive: the day after the last one, which is what is stored.
    const end = endsAt ?? new Date(startsAt.getTime() + DAY_MS);
    return [`DTSTART;VALUE=DATE:${date(parisDay(startsAt))}`, `DTEND;VALUE=DATE:${date(parisDay(end))}`];
  }
  return [`DTSTART:${utc(startsAt)}`, ...(endsAt ? [`DTEND:${utc(endsAt)}`] : [])];
}

function eventLines(event: CalendarEvent, siteUrl: string, now: Date): string[] {
  const url = `${siteUrl}/agenda/${event.slug}`;
  const description = [event.statusNote, url].filter(Boolean).join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:${event.id}@${new URL(siteUrl).host}`,
    `DTSTAMP:${utc(now)}`,
    `LAST-MODIFIED:${utc(event.updatedAt)}`,
    ...datesOf(event),
    `SUMMARY:${escapeText(event.title)}`,
    ...(event.place ? [`LOCATION:${escapeText(`${event.place.name}, ${event.place.postalAddress}`)}`] : []),
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${url}`,
    'END:VEVENT',
  ];
}

/** A whole calendar: the agenda, or one event to add. */
export function calendar(events: CalendarEvent[], { siteUrl, name, now = new Date() }: { siteUrl: string; name: string; now?: Date }) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ALPE Plaisance du Touch//Site//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    // Calendar applications check again every few hours, not more.
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap((event) => eventLines(event, siteUrl, now)),
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}
