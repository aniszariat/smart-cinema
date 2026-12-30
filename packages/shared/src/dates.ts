/**
 * Calendar days in Africa/Tunis (docs/02 §4.5), as YYYY-MM-DD: showtime days, date filters and the
 * 14-day date strips. The web app, the mock API and the API count days the same way.
 */
import { SHOWTIME_DAYS_AHEAD, TIME_ZONE } from './constants';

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

/** Today and the following days that showtimes are planned for (docs/01 §8). */
export function upcomingDays(now: Date = new Date(), count = SHOWTIME_DAYS_AHEAD): string[] {
  const today = tunisToday(now);
  return Array.from({ length: count }, (_, index) => addDays(today, index));
}

/** Noon UTC on that day: safe to format with `timeZone: 'UTC'` without slipping a day. */
export function dateAtNoon(date: string): Date {
  const [year, month, day] = parseDate(date);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

// Made once: building a formatter is slow, and the demo showtimes convert thousands of times.
const OFFSET_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  timeZoneName: 'longOffset',
});

/** Offset of Africa/Tunis from UTC, in minutes, at a given instant. */
function tunisOffsetMinutes(instant: Date): number {
  const name = OFFSET_FORMAT.formatToParts(instant).find(
    (part) => part.type === 'timeZoneName',
  )?.value;
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? '');
  if (!match) return 0; // "GMT" alone means UTC+0
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * A local Africa/Tunis date and time (minutes after midnight) as a UTC Date: showtimes are planned
 * in local time and stored in UTC (docs/02 §4.5).
 */
export function tunisLocalToUtc(date: string, minutesAfterMidnight: number): Date {
  const [year, month, day] = parseDate(date);
  const asIfUtc = Date.UTC(year, month - 1, day, 0, minutesAfterMidnight);
  return new Date(asIfUtc - tunisOffsetMinutes(new Date(asIfUtc)) * 60_000);
}
