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
