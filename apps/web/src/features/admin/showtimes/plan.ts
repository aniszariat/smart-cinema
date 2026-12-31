/**
 * The showtime planner's rules on the page (docs/01 AD-06, BR-06, BR-07): where shows sit on the day's
 * timeline, which ones a new show would clash with, the days a repeat covers and what the form
 * still needs. The server checks all of it again; this only lets the planner see it first.
 */
import {
  addDays,
  BULK_MAX_DAYS,
  dateAtNoon,
  tunisLocalToUtc,
  tunisToday,
  type AdminShowtime,
  type FilmFormat,
  type PlannerCinema,
} from '@smart-cinema/shared';

const MINUTE = 60_000;

/** Width of an hour on the timeline, in px. */
export const HOUR_PX = 56;

/** The day's timeline runs at least from 10:00 to midnight, longer when shows do. */
const FIRST_HOUR = 10;
const LAST_HOUR = 24;
/** Shows can't run past 06:00 the next morning on the timeline. */
const LATEST_HOUR = 30;

/** Minutes after the day's midnight in Africa/Tunis; more than 1440 after the next midnight. */
export function minutesInto(date: string, iso: string): number {
  return Math.round((Date.parse(iso) - tunisLocalToUtc(date, 0).getTime()) / MINUTE);
}

/** "21:05" as minutes after midnight; null unless it's a time on a 24-hour clock. */
export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Minutes after midnight as "21:05"; times after the next midnight wrap round to "01:30". */
export function clock(minutes: number): string {
  const inDay = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/** A stretch of the day: the show, and the screen busy until cleaning ends. */
export interface Span {
  start: number;
  busyUntil: number;
}

/** The hours the timeline shows: every show of the day fits, cleaning included. */
export function axisHours(spans: readonly Span[]): { from: number; to: number } {
  let from = FIRST_HOUR;
  let to = LAST_HOUR;
  for (const span of spans) {
    from = Math.min(from, Math.floor(span.start / 60));
    to = Math.max(to, Math.ceil(span.busyUntil / 60));
  }
  return { from: Math.max(0, from), to: Math.min(LATEST_HOUR, to) };
}

/** Where a time sits on the timeline, in px from its start. */
export function offsetPx(minutes: number, fromHour: number): number {
  return ((minutes - fromHour * 60) / 60) * HOUR_PX;
}

/**
 * The scheduled showtimes on the screen that a show from `start` to `busyUntil` would overlap,
 * cleaning included on both sides (BR-07). Cancelled showtimes free the screen.
 */
export function clashesWith(
  showtimes: readonly AdminShowtime[],
  screenId: string,
  start: Date,
  busyUntil: Date,
): AdminShowtime[] {
  return showtimes.filter(
    (other) =>
      other.status === 'scheduled' &&
      other.screen.id === screenId &&
      Date.parse(other.startsAt) < busyUntil.getTime() &&
      start.getTime() < Date.parse(other.blockedUntil),
  );
}

/** The show being planned: when it ends, and what it clashes with on the day shown. */
export interface Preview {
  screenName: string;
  start: number;
  end: number;
  busyUntil: number;
  runtime: number;
  preshow: number;
  clashes: AdminShowtime[];
}

/**
 * Where a new show would sit (BR-06): it ends after the film plus the cinema's pre-show, and the
 * screen is busy until cleaning ends. Null until the film, screen and start are known.
 */
export function previewOf(
  draft: Pick<ShowtimeDraft, 'screenId' | 'start'>,
  date: string,
  cinemas: readonly PlannerCinema[],
  runtime: number | undefined,
  showtimes: readonly AdminShowtime[],
): Preview | null {
  const start = parseClock(draft.start);
  const cinema = cinemas.find((c) => c.screens.some((s) => s.id === draft.screenId));
  const screen = cinema?.screens.find((s) => s.id === draft.screenId);
  if (start === null || !cinema || !screen || runtime === undefined) return null;
  const end = start + cinema.preshowMinutes + runtime;
  const busyUntil = end + cinema.cleaningMinutes;
  const startAt = tunisLocalToUtc(date, start);
  return {
    screenName: screen.name,
    start,
    end,
    busyUntil,
    runtime,
    preshow: cinema.preshowMinutes,
    clashes: clashesWith(
      showtimes,
      screen.id,
      startAt,
      new Date(startAt.getTime() + (busyUntil - start) * MINUTE),
    ),
  };
}

/** When the screen is free again after the day's last scheduled show, rounded up to 15 minutes. */
export function nextFreeStart(
  showtimes: readonly AdminShowtime[],
  screenId: string,
  date: string,
): number | null {
  const ends = showtimes
    .filter((s) => s.status === 'scheduled' && s.screen.id === screenId)
    .map((s) => minutesInto(date, s.blockedUntil));
  if (!ends.length) return null;
  const free = Math.ceil(Math.max(...ends) / 15) * 15;
  return free < 1440 ? free : null;
}

/** Days of the week in the planner's order: Monday first, as in Tunisia. 0 is Sunday. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

/** The weekday of a YYYY-MM-DD date: 0 is Sunday … 6 Saturday. */
export function weekdayOf(date: string): number {
  return dateAtNoon(date).getUTCDay();
}

/** The days from `from` to `to` that fall on the chosen weekdays. */
export function repeatDays(from: string, to: string, weekdays: readonly number[]): string[] {
  const days: string[] = [];
  for (let date = from; date <= to && days.length <= BULK_MAX_DAYS; date = addDays(date, 1)) {
    if (weekdays.includes(weekdayOf(date))) days.push(date);
  }
  return days;
}

/** Language versions shown in Tunisia (docs/01 C-04). */
export type VersionChoice = 'vostfr' | 'vf' | 'vo';

/** The versions a film can be shown in: a French film only in its own language. */
export function versionChoices(originalLanguage: string): VersionChoice[] {
  return originalLanguage === 'fr' ? ['vo'] : ['vostfr', 'vf', 'vo'];
}

/** What the contract needs for a version: the sound's language and the subtitles'. */
export function versionFields(
  choice: VersionChoice,
  originalLanguage: string,
): { audioLanguage: string; subtitleLanguage: string | null } {
  if (choice === 'vf') return { audioLanguage: 'fr', subtitleLanguage: null };
  return { audioLanguage: originalLanguage, subtitleLanguage: choice === 'vostfr' ? 'fr' : null };
}

export interface ShowtimeDraft {
  filmId: string;
  screenId: string;
  format: FilmFormat | '';
  version: VersionChoice;
  /** HH:MM in Africa/Tunis. */
  start: string;
  /** Last day of a repeat; the day itself when it doesn't repeat. */
  until: string;
  /** Weekdays to repeat on (0 Sunday … 6 Saturday). */
  weekdays: number[];
}

export function emptyDraft(date: string): ShowtimeDraft {
  return {
    filmId: '',
    screenId: '',
    format: '',
    version: 'vostfr',
    start: '',
    until: date,
    weekdays: [...WEEK],
  };
}

export type DraftField = 'filmId' | 'screenId' | 'format' | 'date' | 'start' | 'until' | 'weekdays';

/** The fields in the form's order, to focus the first wrong one. */
export const DRAFT_FIELDS: readonly DraftField[] = [
  'filmId',
  'screenId',
  'format',
  'date',
  'start',
  'until',
  'weekdays',
];

/** The days a draft creates showtimes on, the first day included. */
export function draftDays(draft: ShowtimeDraft, date: string): string[] {
  return draft.until > date ? repeatDays(date, draft.until, draft.weekdays) : [date];
}

/** What's still wrong with a new showtime, as admin translation keys. */
export function draftProblems(
  draft: ShowtimeDraft,
  date: string,
  now: Date,
): Partial<Record<DraftField, string>> {
  const problems: Partial<Record<DraftField, string>> = {};
  if (!draft.filmId) problems.filmId = 'planner.error.film';
  if (!draft.screenId) problems.screenId = 'planner.error.screen';
  else if (!draft.format) problems.format = 'planner.error.format';
  const start = parseClock(draft.start);
  if (date < tunisToday(now)) problems.date = 'planner.error.pastDay';
  else if (start === null) {
    problems.start = draft.start ? 'planner.error.time' : 'planner.error.start';
  } else if (tunisLocalToUtc(date, start).getTime() <= now.getTime()) {
    problems.start = 'planner.error.past';
  }
  if (draft.until < date) problems.until = 'planner.error.untilBefore';
  else if (draft.until >= addDays(date, BULK_MAX_DAYS)) problems.until = 'planner.error.untilFar';
  else if (draftDays(draft, date).length === 0) problems.weekdays = 'planner.error.days';
  return problems;
}
