/** Date helpers for Africa/Tunis: showtimes are planned in local time and stored in UTC (docs/02 §4.5). */
import { TIME_ZONE } from '@smart-cinema/shared';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(date: string): [number, number, number] {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${date}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = parseDate(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Today's date in Africa/Tunis. */
export function tunisToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

/** Offset of Africa/Tunis from UTC, in minutes, at a given instant. */
function tunisOffsetMinutes(instant: Date): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value;
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? '');
  if (!match) return 0; // "GMT" alone means UTC+0
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

/** A local Africa/Tunis date and time (minutes after midnight) as a UTC Date. */
export function tunisLocalToUtc(date: string, minutesAfterMidnight: number): Date {
  const [year, month, day] = parseDate(date);
  const asIfUtc = Date.UTC(year, month - 1, day, 0, minutesAfterMidnight);
  return new Date(asIfUtc - tunisOffsetMinutes(new Date(asIfUtc)) * 60_000);
}
