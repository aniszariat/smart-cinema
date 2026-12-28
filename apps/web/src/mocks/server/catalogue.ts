/**
 * The mock API's catalogue: the demo data with the ids and dates the API will give it (cities,
 * cinemas, screens and seats, films, 14 days of showtimes from today in Africa/Tunis).
 */
import {
  addDays,
  CINEMAS,
  CITIES,
  deterministicUuid,
  FILMS,
  generateShowtimes,
  GENRES,
  LAYOUTS,
  type DemoCinema,
  type DemoCity,
  type DemoFilm,
  type DemoGenre,
  type DemoLayout,
} from '@smart-cinema/demo-data';
import type { FilmFormat, SeatType, Version } from '@smart-cinema/shared';

export const FORMAT_ORDER: readonly FilmFormat[] = ['2D', '3D', 'IMAX', '4DX'];

export interface MockSeat {
  id: string;
  row: string;
  number: number;
  gridRow: number;
  gridCol: number;
  type: SeatType;
  capacity: 1 | 2;
}

export interface MockScreen {
  id: string;
  name: string;
  formats: readonly FilmFormat[];
  layout: DemoLayout;
  seats: MockSeat[];
  seatsById: Map<string, MockSeat>;
}

export interface MockCinema {
  id: string;
  demo: DemoCinema;
  city: DemoCity;
  screens: MockScreen[];
  /** Formats of all its screens, in FORMAT_ORDER. */
  formats: FilmFormat[];
}

export interface MockFilm {
  id: string;
  demo: DemoFilm;
  /** Release date in Tunisia (YYYY-MM-DD). */
  releaseDate: string;
  genres: DemoGenre[];
}

export interface MockShowtime {
  id: string;
  film: MockFilm;
  cinema: MockCinema;
  screen: MockScreen;
  /** Day in Africa/Tunis. */
  date: string;
  /** Days after the catalogue's first day. */
  dayOffset: number;
  /** Start in minutes after midnight, Africa/Tunis. */
  localStart: number;
  startsAt: string;
  endsAt: string;
  startsAtMs: number;
  format: FilmFormat;
  audioLanguage: string;
  subtitleLanguage: string | null;
  version: Version;
}

export interface Catalogue {
  today: string;
  cities: readonly DemoCity[];
  genres: readonly DemoGenre[];
  cinemas: MockCinema[];
  cinemaBySlug: Map<string, MockCinema>;
  films: MockFilm[];
  filmBySlug: Map<string, MockFilm>;
  /** In start order. */
  showtimes: MockShowtime[];
  showtimeById: Map<string, MockShowtime>;
}

const tunisClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tunis',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function localMinutes(iso: string): number {
  const [hours = 0, minutes = 0] = tunisClock.format(new Date(iso)).split(':').map(Number);
  return hours * 60 + minutes;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

function buildScreen(cinema: DemoCinema, index: number): MockScreen {
  const demo = cinema.screens[index];
  if (!demo) throw new Error(`No screen ${String(index)} in ${cinema.slug}`);
  const layout = LAYOUTS[demo.layout];
  const seats = layout.seats.map((seat): MockSeat => ({
    id: deterministicUuid(
      `seat|${cinema.slug}|${demo.name}|${seat.rowLabel}${String(seat.seatNumber)}`,
    ),
    row: seat.rowLabel,
    number: seat.seatNumber,
    gridRow: seat.gridRow,
    gridCol: seat.gridCol,
    type: seat.type,
    capacity: seat.capacity,
  }));
  return {
    id: deterministicUuid(`screen|${cinema.slug}|${demo.name}`),
    name: demo.name,
    formats: demo.formats,
    layout,
    seats,
    seatsById: new Map(seats.map((seat) => [seat.id, seat])),
  };
}

export function buildCatalogue(today: string): Catalogue {
  const cityBySlug = new Map(CITIES.map((city) => [city.slug, city]));
  const genreBySlug = new Map(GENRES.map((genre) => [genre.slug, genre]));

  const cinemas = CINEMAS.map((demo): MockCinema => {
    const city = cityBySlug.get(demo.city);
    if (!city) throw new Error(`Unknown city ${demo.city}`);
    const screens = demo.screens.map((_, index) => buildScreen(demo, index));
    const formats = FORMAT_ORDER.filter((format) =>
      screens.some((screen) => screen.formats.includes(format)),
    );
    return { id: deterministicUuid(`cinema|${demo.slug}`), demo, city, screens, formats };
  });
  const cinemaBySlug = new Map(cinemas.map((cinema) => [cinema.demo.slug, cinema]));

  const films = FILMS.map((demo): MockFilm => ({
    id: deterministicUuid(`film|${demo.slug}`),
    demo,
    releaseDate: addDays(today, demo.releaseOffsetDays),
    genres: demo.genres.flatMap((slug) => genreBySlug.get(slug) ?? []),
  }));
  const filmBySlug = new Map(films.map((film) => [film.demo.slug, film]));

  const showtimes = generateShowtimes({ startDate: today })
    .map((demo): MockShowtime => {
      const film = filmBySlug.get(demo.filmSlug);
      const cinema = cinemaBySlug.get(demo.cinemaSlug);
      const screen = cinema?.screens.find((s) => s.name === demo.screenName);
      if (!film || !cinema || !screen) throw new Error(`Broken demo showtime ${demo.id}`);
      return {
        id: demo.id,
        film,
        cinema,
        screen,
        date: demo.date,
        dayOffset: daysBetween(today, demo.date),
        localStart: localMinutes(demo.startsAt),
        startsAt: demo.startsAt,
        endsAt: demo.endsAt,
        startsAtMs: Date.parse(demo.startsAt),
        format: demo.format,
        audioLanguage: demo.audioLanguage,
        subtitleLanguage: demo.subtitleLanguage,
        version: demo.audioLanguage === film.demo.originalLanguage ? 'original' : 'dubbed',
      };
    })
    .sort(
      (a, b) => a.startsAtMs - b.startsAtMs || a.cinema.demo.slug.localeCompare(b.cinema.demo.slug),
    );

  return {
    today,
    cities: CITIES,
    genres: GENRES,
    cinemas,
    cinemaBySlug,
    films,
    filmBySlug,
    showtimes,
    showtimeById: new Map(showtimes.map((showtime) => [showtime.id, showtime])),
  };
}
