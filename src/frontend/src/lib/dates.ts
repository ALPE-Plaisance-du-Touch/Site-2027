const TIME_ZONE = 'Europe/Paris';

const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: TIME_ZONE });
const MOMENT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
});
const OFFSET = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' });

/** French writes the first of a month « 1er », which Intl does not. */
const withOrdinal = (date: string) => date.replace(/^1(?=\s)/, '1er');

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export function formatDay(date: string): string {
  return withOrdinal(DAY.format(new Date(date)));
}

export function formatMoment(date: string): string {
  return withOrdinal(MOMENT.format(new Date(date)));
}

/**
 * Midnight in Paris at the start of a day typed as 2026-12-07, or null when it is not a day.
 * The clocks change at 1:00 UTC, so midnight UTC always has the offset of midnight in Paris.
 */
export function startOfDay(day: string, daysLater = 0): string | null {
  const date = new Date(`${day}T00:00:00Z`);
  if (!DAY_FORMAT.test(day) || Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + daysLater);
  const zone = OFFSET.formatToParts(date).find(({ type }) => type === 'timeZoneName')?.value;
  return `${date.toISOString().slice(0, 10)}T00:00:00${zone?.replace('GMT', '') || 'Z'}`;
}

const LOCAL_MOMENT = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

/**
 * The instant of a date and time typed in Paris, such as 2027-03-14T09:30 from a
 * `datetime-local` field, or null. The offset is the one of that day at noon, so that a time
 * typed on the night the clocks change is off by an hour at worst.
 */
export function parisInstant(local: string): string | null {
  const match = LOCAL_MOMENT.exec(local);
  if (!match) return null;
  const [, day, hours, minutes] = match;
  const noon = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(noon.getTime())) return null;
  const zone = OFFSET.formatToParts(noon).find(({ type }) => type === 'timeZoneName')?.value;
  const instant = new Date(`${day}T${hours}:${minutes}:00${zone?.replace('GMT', '') || 'Z'}`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

const LOCAL_PARTS = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** An instant as a `datetime-local` field shows it, in Paris. */
export function parisLocal(instant: string): string {
  return LOCAL_PARTS.format(new Date(instant)).replace(' ', 'T');
}

const TIME_OF_DAY = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone: TIME_ZONE });

/**
 * When an event takes place, as people say it: « 14 mars 2027 », « 14 mars 2027 au 15 mars 2027 »,
 * « 14 mars 2027 à 20:00 – 22:00 ». Days of an all-day event are read as they are, in Paris.
 */
export function formatEventDates({
  allDay,
  startsAt,
  endsAt,
}: {
  allDay: boolean;
  startsAt: string;
  endsAt: string | null;
}): string {
  if (allDay) {
    const first = formatDay(`${startsAt}T12:00:00Z`);
    return endsAt && endsAt !== startsAt ? `${first} au ${formatDay(`${endsAt}T12:00:00Z`)}` : first;
  }
  const start = formatMoment(startsAt);
  if (!endsAt) return start;
  const sameDay = parisLocal(startsAt).slice(0, 10) === parisLocal(endsAt).slice(0, 10);
  return sameDay ? `${start} – ${TIME_OF_DAY.format(new Date(endsAt))}` : `${start} au ${formatMoment(endsAt)}`;
}

/** The school year in progress, as « 2026-2027 »: it starts in September, in Paris. */
export function currentSchoolYear(now = new Date()): string {
  const [year = 0, month = 0] = parisLocal(now.toISOString()).split('-').map(Number);
  const first = month >= 9 ? year : year - 1;
  return `${first}-${first + 1}`;
}

const DAY_OF_MONTH = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', timeZone: TIME_ZONE });
const SHORT_MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: TIME_ZONE });
const LONG_DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: TIME_ZONE });

/** The first day of an event, as its tile shows it: « 14 » and « mars ». */
export function eventTile({ allDay, startsAt }: { allDay: boolean; startsAt: string }) {
  const date = new Date(allDay ? `${startsAt}T12:00:00Z` : startsAt);
  return { day: DAY_OF_MONTH.format(date), month: SHORT_MONTH.format(date).replace('.', '') };
}

/** « 14 mars 2027 », as a visitor reads a date of publication. */
export function formatLongDay(date: string): string {
  return withOrdinal(LONG_DAY.format(new Date(date)));
}

const MONTH_OF_YEAR = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: TIME_ZONE });

/** « Mars 2027 », the month an event starts in, in Paris. */
export function eventMonth({ allDay, startsAt }: { allDay: boolean; startsAt: string }): string {
  const label = MONTH_OF_YEAR.format(new Date(allDay ? `${startsAt}T12:00:00Z` : startsAt));
  return label.charAt(0).toLocaleUpperCase('fr') + label.slice(1);
}
