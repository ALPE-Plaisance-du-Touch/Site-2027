const TIME_ZONE = 'Europe/Paris';

const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: TIME_ZONE });
const MOMENT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
});
const OFFSET = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' });

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export function formatDay(date: string): string {
  return DAY.format(new Date(date));
}

export function formatMoment(date: string): string {
  return MOMENT.format(new Date(date));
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
