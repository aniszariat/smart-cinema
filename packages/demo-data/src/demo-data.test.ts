import {
  ageRatingSchema,
  filmFormatSchema,
  idSchema,
  MAX_PEOPLE_PER_BOOKING,
  slugSchema,
} from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import {
  addDays,
  backdropSvg,
  CINEMAS,
  CITIES,
  DEMO_CUSTOMER_PASSWORD,
  DEMO_CUSTOMERS,
  deterministicUuid,
  FEATURED_FILM_SLUG,
  FILMS,
  generateShowtimes,
  GENRES,
  LAYOUTS,
  posterSvg,
  suitsFormat,
  tunisLocalToUtc,
  tunisToday,
  wrapTitle,
  type DemoShowtime,
} from './index';

const START = '2026-12-28';
const showtimes = generateShowtimes({ startDate: START });

function minutes(iso: string): number {
  return new Date(iso).getTime() / 60_000;
}

function tunisClock(iso: string): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(iso))
    .split(':')
    .map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

describe('cinemas', () => {
  it('has the 6 demo cinemas with unique slugs', () => {
    expect(CINEMAS).toHaveLength(6);
    expect(new Set(CINEMAS.map((c) => c.slug)).size).toBe(6);
    for (const cinema of CINEMAS) expect(slugSchema.safeParse(cinema.slug).success).toBe(true);
  });

  it('places every cinema in a known city named in the 4 languages', () => {
    const slugs = new Set(CITIES.map((city) => city.slug));
    expect(slugs.size).toBe(CITIES.length);
    for (const city of CITIES) {
      expect(slugSchema.safeParse(city.slug).success).toBe(true);
      expect(Object.values(city.name).every((name) => name.length > 0)).toBe(true);
    }
    for (const cinema of CINEMAS) expect(slugs.has(cinema.city)).toBe(true);
  });

  it('names screens uniquely within each cinema', () => {
    for (const cinema of CINEMAS) {
      const names = cinema.screens.map((s) => s.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('prices every format each cinema shows, for both seat types, in whole dinars', () => {
    for (const cinema of CINEMAS) {
      const formats = new Set(cinema.screens.flatMap((s) => s.formats));
      for (const format of formats) {
        for (const seatType of ['standard', 'couple'] as const) {
          const price = cinema.prices.find((p) => p.format === format && p.seatType === seatType);
          expect(price, `${cinema.slug} ${format} ${seatType}`).toBeDefined();
          expect(Number.isInteger(price?.priceTnd)).toBe(true);
        }
      }
    }
  });

  it('only uses known formats', () => {
    for (const format of CINEMAS.flatMap((c) => c.screens.flatMap((s) => s.formats))) {
      expect(filmFormatSchema.safeParse(format).success).toBe(true);
    }
  });
});

describe('layouts', () => {
  it('stays roughly between 80 and 300 seats', () => {
    for (const layout of Object.values(LAYOUTS)) {
      expect(layout.capacity).toBeGreaterThanOrEqual(80);
      expect(layout.capacity).toBeLessThanOrEqual(300);
    }
  });

  it('never puts two seats in the same cell, and couple seats take 2 columns', () => {
    for (const layout of Object.values(LAYOUTS)) {
      const cells = new Set<string>();
      for (const seat of layout.seats) {
        const width = seat.type === 'couple' ? 2 : 1;
        expect(seat.capacity).toBe(width);
        for (let c = seat.gridCol; c < seat.gridCol + width; c++) {
          const key = `${seat.gridRow}:${c}`;
          expect(cells.has(key), `${layout.size} ${key}`).toBe(false);
          cells.add(key);
          expect(c).toBeLessThan(layout.columns);
        }
      }
    }
  });

  it('numbers seats uniquely in each row', () => {
    for (const layout of Object.values(LAYOUTS)) {
      const ids = layout.seats.map((s) => `${s.rowLabel}${s.seatNumber}`);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('puts couple seats in the back row, except in the 4DX room', () => {
    for (const layout of Object.values(LAYOUTS)) {
      const coupleRows = new Set(
        layout.seats.filter((s) => s.type === 'couple').map((s) => s.gridRow),
      );
      if (layout.size === '4dx') expect(coupleRows.size).toBe(0);
      else expect([...coupleRows]).toEqual([layout.rows - 1]);
    }
  });

  it('can always seat the largest allowed party in one row of standard seats', () => {
    for (const layout of Object.values(LAYOUTS)) {
      const back = layout.seats.filter((s) => s.gridRow === layout.rows - 2);
      expect(back.length).toBeGreaterThanOrEqual(MAX_PEOPLE_PER_BOOKING);
    }
  });
});

describe('films and genres', () => {
  it('has about 24 films with unique, valid slugs that end with the year', () => {
    expect(FILMS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(FILMS.map((f) => f.slug)).size).toBe(FILMS.length);
    for (const film of FILMS) {
      expect(slugSchema.safeParse(film.slug).success).toBe(true);
      expect(film.slug.endsWith(`-${film.year}`)).toBe(true);
    }
  });

  it('only uses known genres and age ratings', () => {
    const genres = new Set(GENRES.map((g) => g.slug));
    for (const film of FILMS) {
      expect(ageRatingSchema.safeParse(film.ageRating).success).toBe(true);
      for (const genre of film.genres)
        expect(genres.has(genre), `${film.slug} ${genre}`).toBe(true);
    }
  });

  it('has a synopsis in every language and at least one director', () => {
    for (const film of FILMS) {
      expect(film.directors.length).toBeGreaterThan(0);
      for (const text of Object.values(film.synopsis)) expect(text.length).toBeGreaterThan(20);
    }
  });

  it('has both films now showing and coming soon, and a featured film now showing', () => {
    expect(FILMS.some((f) => f.releaseOffsetDays <= 0)).toBe(true);
    expect(FILMS.some((f) => f.releaseOffsetDays > 0)).toBe(true);
    const featured = FILMS.find((f) => f.slug === FEATURED_FILM_SLUG);
    expect(featured?.releaseOffsetDays).toBeLessThanOrEqual(0);
  });
});

describe('time helpers', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('converts Tunis local time (UTC+1, no daylight saving) to UTC', () => {
    expect(tunisLocalToUtc('2026-12-28', 20 * 60 + 30).toISOString()).toBe(
      '2026-12-28T19:30:00.000Z',
    );
    expect(tunisLocalToUtc('2027-07-14', 0).toISOString()).toBe('2027-07-13T23:00:00.000Z');
  });

  it('gives the Tunis date, which can differ from the UTC date', () => {
    expect(tunisToday(new Date('2026-12-27T23:30:00Z'))).toBe('2026-12-28');
  });
});

describe('ids', () => {
  it('derives stable, valid uuids', () => {
    expect(deterministicUuid('a')).toBe(deterministicUuid('a'));
    expect(deterministicUuid('a')).not.toBe(deterministicUuid('b'));
    expect(idSchema.safeParse(deterministicUuid('showtime|x')).success).toBe(true);
  });
});

describe('showtime generator', () => {
  it('is deterministic for a given start date', () => {
    expect(generateShowtimes({ startDate: START, days: 2 })).toEqual(
      generateShowtimes({ startDate: START, days: 2 }),
    );
  });

  it('gives every showtime a unique, valid id', () => {
    expect(new Set(showtimes.map((s) => s.id)).size).toBe(showtimes.length);
    for (const s of showtimes.slice(0, 50)) expect(idSchema.safeParse(s.id).success).toBe(true);
  });

  it('covers every screen of every cinema for 14 days with 4–5 shows a day', () => {
    const days = new Set(showtimes.map((s) => s.date));
    expect(days.size).toBe(14);
    const perScreenDay = new Map<string, number>();
    for (const s of showtimes) {
      const key = `${s.cinemaSlug}|${s.screenName}|${s.date}`;
      perScreenDay.set(key, (perScreenDay.get(key) ?? 0) + 1);
    }
    const screenCount = CINEMAS.reduce((n, c) => n + c.screens.length, 0);
    expect(perScreenDay.size).toBe(screenCount * 14);
    for (const [key, count] of perScreenDay) {
      expect(count, key).toBeGreaterThanOrEqual(4);
      expect(count, key).toBeLessThanOrEqual(5);
    }
  });

  it('never overlaps shows on a screen, counting cleaning time', () => {
    const byScreen = new Map<string, DemoShowtime[]>();
    for (const s of showtimes) {
      const key = `${s.cinemaSlug}|${s.screenName}`;
      byScreen.set(key, [...(byScreen.get(key) ?? []), s]);
    }
    for (const [key, list] of byScreen) {
      const sorted = [...list].sort((a, b) => minutes(a.startsAt) - minutes(b.startsAt));
      for (let i = 1; i < sorted.length; i++) {
        const previous = sorted[i - 1];
        const current = sorted[i];
        if (!previous || !current) continue;
        expect(minutes(current.startsAt), key).toBeGreaterThanOrEqual(
          minutes(previous.blockedUntil),
        );
      }
    }
  });

  it('computes end and blocked times from runtime, pre-show and cleaning', () => {
    for (const s of showtimes.slice(0, 200)) {
      const film = FILMS.find((f) => f.slug === s.filmSlug);
      const cinema = CINEMAS.find((c) => c.slug === s.cinemaSlug);
      if (!film || !cinema) throw new Error('Unknown film or cinema');
      expect(minutes(s.endsAt) - minutes(s.startsAt)).toBe(
        cinema.preshowMinutes + film.runtimeMinutes,
      );
      expect(minutes(s.blockedUntil) - minutes(s.endsAt)).toBe(cinema.cleaningMinutes);
    }
  });

  it('starts shows between 10:30 and 23:30 Tunis time', () => {
    for (const s of showtimes) {
      const clock = tunisClock(s.startsAt);
      expect(clock).toBeGreaterThanOrEqual(10 * 60 + 30);
      expect(clock).toBeLessThanOrEqual(23 * 60 + 30);
    }
  });

  it('shows each film only in formats its screen supports and only after release', () => {
    for (const s of showtimes) {
      const cinema = CINEMAS.find((c) => c.slug === s.cinemaSlug);
      const screen = cinema?.screens.find((sc) => sc.name === s.screenName);
      const film = FILMS.find((f) => f.slug === s.filmSlug);
      if (!screen || !film) throw new Error('Unknown screen or film');
      expect(screen.formats).toContain(s.format);
      expect(suitsFormat(film, s.format)).toBe(true);
      const day = (Date.parse(s.date) - Date.parse(START)) / 86_400_000;
      expect(film.releaseOffsetDays).toBeLessThanOrEqual(day);
      expect(s.capacity).toBe(LAYOUTS[screen.layout].capacity);
    }
  });

  it('uses subtitles exactly when the audio is the original English', () => {
    for (const s of showtimes) {
      expect(s.subtitleLanguage).toBe(s.audioLanguage === 'en' ? 'fr' : null);
    }
    expect(showtimes.some((s) => s.audioLanguage === 'fr')).toBe(true);
  });

  it('brings coming-soon films in from their release day, on many screens', () => {
    const longer = generateShowtimes({ startDate: START, days: 20 });
    const released = FILMS.filter((f) => f.releaseOffsetDays > 0 && f.releaseOffsetDays < 20);
    expect(released.length).toBeGreaterThan(0);
    for (const film of released) {
      const shows = longer.filter((s) => s.filmSlug === film.slug);
      const releaseDate = addDays(START, film.releaseOffsetDays);
      expect(shows.every((s) => s.date >= releaseDate)).toBe(true);
      expect(shows.filter((s) => s.date === releaseDate).length, film.slug).toBeGreaterThan(5);
    }
  });
});

describe('artwork', () => {
  it('fits every title on a poster in at most 3 lines', () => {
    for (const film of FILMS) {
      const { lines, fontSize } = wrapTitle(film.originalTitle);
      expect(lines.length).toBeLessThanOrEqual(3);
      expect(fontSize).toBeGreaterThanOrEqual(14);
      expect(lines.join(' ')).toBe(film.originalTitle);
    }
  });

  it('draws a poster and a backdrop for every film, with the title escaped', () => {
    for (const film of FILMS) {
      const poster = posterSvg(film);
      expect(poster.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(poster).toContain(String(film.year));
      expect(poster).not.toMatch(/<text[^>]*>[^<]*[&'"][^<]*<\/text>/);
      expect(backdropSvg(film)).toContain('viewBox="0 0 1600 700"');
    }
    expect(wrapTitle('Tom & Jerry').lines.join(' ')).toBe('Tom & Jerry');
  });
});

describe('demo customers', () => {
  const films = new Set(FILMS.map((film) => film.slug));
  const genres = new Set(GENRES.map((genre) => genre.slug));

  it('use films, cinemas, genres and formats that exist', () => {
    for (const customer of DEMO_CUSTOMERS) {
      for (const slug of customer.favouriteGenres) expect(genres.has(slug)).toBe(true);
      for (const slug of customer.watchlist) expect(films.has(slug)).toBe(true);
      for (const rating of customer.ratings) expect(films.has(rating.film)).toBe(true);
      for (const booking of customer.bookings) {
        expect(films.has(booking.film)).toBe(true);
        const cinema = CINEMAS.find((c) => c.slug === booking.cinema);
        expect(cinema?.screens.some((screen) => screen.formats.includes(booking.format))).toBe(
          true,
        );
      }
    }
  });

  it('have unique emails, keys and booking keys, and a password the account rules accept', () => {
    expect(new Set(DEMO_CUSTOMERS.map((c) => c.email)).size).toBe(DEMO_CUSTOMERS.length);
    expect(new Set(DEMO_CUSTOMERS.map((c) => c.key)).size).toBe(DEMO_CUSTOMERS.length);
    const keys = DEMO_CUSTOMERS.flatMap((c) => c.bookings.map((b) => `${c.key}|${b.key}`));
    expect(new Set(keys).size).toBe(keys.length);
    expect(DEMO_CUSTOMER_PASSWORD.length).toBeGreaterThanOrEqual(8);
  });

  it('book between 1 and 10 people, with feedback only where a reason rule allows it', () => {
    for (const booking of DEMO_CUSTOMERS.flatMap((c) => c.bookings)) {
      const people = booking.standardSeats + 2 * (booking.coupleSeats ?? 0);
      expect(people).toBeGreaterThanOrEqual(1);
      expect(people).toBeLessThanOrEqual(MAX_PEOPLE_PER_BOOKING);
      if (booking.feedback && booking.feedback.score <= 3) {
        expect(booking.feedback.reasons.length).toBeGreaterThan(0);
      }
    }
  });
});
