/**
 * Showtime generator: every screen of every cinema, for the next 14 days, 4–5 shows a day
 * (docs/01 §8). Deterministic: the same start date always gives the same showtimes.
 *
 * Rules:
 * - each screen alternates two films a day, chosen with a bias toward the newest releases;
 *   a film released during the period opens on about half the screens in its first week
 * - shows start from 10:30 (13:00 in single-screen cinemas); the last one starts by 23:30;
 *   when fewer than 4 shows would fit, the day starts earlier (never before 10:30)
 * - the next show starts when the screen is free again (blockedUntil), rounded up to 15 minutes,
 *   so shows on a screen never overlap (docs/03 showtimes_no_overlap)
 * - IMAX, 4DX and 3D show only films suited to them; a 3D screen shows 3D about 70% of the time
 * - animated films alternate French-dubbed (VF) and original with French subtitles (VOSTFR);
 *   other films are dubbed about 15% of the time
 * - a film is shown only from its release date
 */
import { SHOWTIME_DAYS_AHEAD, type FilmFormat } from '@smart-cinema/shared';

import { CINEMAS } from './cinemas';
import { FILMS } from './films';
import { LAYOUTS } from './layouts';
import { createRandom, deterministicUuid } from './random';
import { addDays, tunisLocalToUtc } from './time';
import type { DemoFilm, DemoShowtime } from './types';

const FIRST_START = 10 * 60 + 30;
const FIRST_START_SINGLE_SCREEN = 13 * 60;
const LAST_START = 23 * 60 + 30;
const MIN_SHOWS_PER_DAY = 4;
const MAX_SHOWS_PER_DAY = 5;
const SLOT_MINUTES = 15;
const OPENING_WEEK_DAYS = 7;
const OPENING_WEEK_SHARE = 0.5;

const SPECTACLE_GENRES = new Set(['sci-fi', 'adventure', 'action', 'animation', 'fantasy']);

/** Whether a film suits a premium format (3D, IMAX, 4DX). */
export function suitsFormat(film: DemoFilm, format: FilmFormat): boolean {
  return format === '2D' || film.genres.some((genre) => SPECTACLE_GENRES.has(genre));
}

function roundUp(minutes: number, step: number): number {
  return Math.ceil(minutes / step) * step;
}

function pad(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}`;
}

export interface GenerateShowtimesOptions {
  /** First day, in Africa/Tunis (YYYY-MM-DD). Usually today. */
  startDate: string;
  /** Number of days, 14 by default. */
  days?: number;
  /**
   * Days from today to `startDate`, which release dates count from: negative for the programme
   * already played (the reports' history). 0 by default.
   */
  firstDay?: number;
}

/** Generated programmes by their options: the mock builds the same ones again on every start. */
const generated = new Map<string, readonly DemoShowtime[]>();
const GENERATED_KEPT = 8;

/**
 * The demo programme of `days` days from `startDate`. The same options give the same showtimes,
 * so the result is shared between callers: copy it before changing it.
 */
export function generateShowtimes(options: GenerateShowtimesOptions): readonly DemoShowtime[] {
  const { startDate, days = SHOWTIME_DAYS_AHEAD, firstDay = 0 } = options;
  const key = `${startDate}|${String(days)}|${String(firstDay)}`;
  let showtimes = generated.get(key);
  if (!showtimes) {
    showtimes = buildShowtimes(startDate, days, firstDay);
    if (generated.size >= GENERATED_KEPT) generated.clear();
    generated.set(key, showtimes);
  }
  return showtimes;
}

function buildShowtimes(startDate: string, days: number, firstDay: number): DemoShowtime[] {
  const showtimes: DemoShowtime[] = [];

  for (let index = 0; index < days; index++) {
    const date = addDays(startDate, index);
    /** Days from today, as release dates count. */
    const day = firstDay + index;
    // Newest first: the picker favours the front of the list, so new releases get the most screens.
    const released = FILMS.filter((film) => film.releaseOffsetDays <= day).sort(
      (a, b) => b.releaseOffsetDays - a.releaseOffsetDays,
    );

    for (const cinema of CINEMAS) {
      const singleScreen = cinema.screens.length === 1;

      cinema.screens.forEach((screen, screenIndex) => {
        const premium = screen.formats.find((format) => format !== '2D');
        const pool =
          premium && premium !== '3D'
            ? released.filter((film) => suitsFormat(film, premium))
            : released;
        const fallback = pool[0];
        if (!fallback) return;

        // Seeded by cinema, screen and date, so a given date always gets the same plan.
        const random = createRandom(`${cinema.slug}|${screen.name}|${date}`);
        const pick = (from: readonly DemoFilm[]): DemoFilm =>
          from[Math.floor(Math.pow(random(), 1.5) * from.length)] ?? fallback;
        const opening = pool.filter(
          (film) => film.releaseOffsetDays > 0 && day - film.releaseOffsetDays < OPENING_WEEK_DAYS,
        );
        const first =
          opening.length > 0 && random() < OPENING_WEEK_SHARE ? pick(opening) : pick(pool);
        let second = pick(pool);
        for (let tries = 0; second === first && pool.length > 1 && tries < 12; tries++)
          second = pick(pool);

        const layout = LAYOUTS[screen.layout];
        const busyMinutes = (film: DemoFilm): number =>
          cinema.preshowMinutes + film.runtimeMinutes + cinema.cleaningMinutes;

        /** Start times (minutes after midnight) of the day's shows, alternating the two films. */
        const plan = (firstStart: number): number[] => {
          const starts: number[] = [];
          let start = firstStart;
          while (starts.length < MAX_SHOWS_PER_DAY && start <= LAST_START) {
            starts.push(start);
            const film = starts.length % 2 === 1 ? first : second;
            start = roundUp(start + busyMinutes(film), SLOT_MINUTES);
          }
          return starts;
        };

        let firstStart =
          (singleScreen ? FIRST_START_SINGLE_SCREEN : FIRST_START) +
          (screenIndex % 4) * 20 +
          Math.floor(random() * 3) * 10;
        let starts = plan(firstStart);
        while (starts.length < MIN_SHOWS_PER_DAY && firstStart > FIRST_START) {
          firstStart = Math.max(FIRST_START, firstStart - 10);
          starts = plan(firstStart);
        }

        starts.forEach((start, show) => {
          const film = show % 2 === 0 ? first : second;
          const format: FilmFormat =
            premium === '3D'
              ? suitsFormat(film, '3D') && random() < 0.7
                ? '3D'
                : '2D'
              : (premium ?? '2D');
          const dubbed = film.genres.includes('animation') ? show % 2 === 0 : random() < 0.15;

          const startsAt = tunisLocalToUtc(date, start);
          const endsAt = new Date(
            startsAt.getTime() + (cinema.preshowMinutes + film.runtimeMinutes) * 60_000,
          );
          const blockedUntil = new Date(endsAt.getTime() + cinema.cleaningMinutes * 60_000);

          showtimes.push({
            id: deterministicUuid(`showtime|${cinema.slug}|${screen.name}|${date}|${pad(start)}`),
            filmSlug: film.slug,
            cinemaSlug: cinema.slug,
            screenName: screen.name,
            date,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            blockedUntil: blockedUntil.toISOString(),
            format,
            audioLanguage: dubbed ? 'fr' : 'en',
            subtitleLanguage: dubbed ? null : 'fr',
            layout: screen.layout,
            capacity: layout.capacity,
          });
        });
      });
    }
  }

  return showtimes;
}
