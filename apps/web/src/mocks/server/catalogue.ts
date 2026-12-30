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
  hashString,
  HISTORY_DAYS,
  GENRES,
  LAYOUTS,
  type DemoCinema,
  type DemoCity,
  type DemoFilm,
  type DemoGenre,
  type DemoLayout,
  type DemoPrice,
  type PosterMotif,
} from '@smart-cinema/demo-data';
import { pickLocalized, SHOWTIME_DAYS_AHEAD } from '@smart-cinema/shared';
import type {
  FilmCredit,
  FilmFormat,
  Locale,
  FilmInput,
  FilmSource,
  SeatType,
  ShowtimeStatus,
  Version,
} from '@smart-cinema/shared';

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

/**
 * A screen with one seat layout version. Saving a layout makes a new MockScreen with the same id:
 * the cinema lists the newest, and showtimes keep the version they were created with (docs/03 §3).
 */
export interface MockScreen {
  id: string;
  cinemaId: string;
  name: string;
  formats: readonly FilmFormat[];
  isActive: boolean;
  /** Size of the grid and the people it seats; `size` names the demo room it came from. */
  layout: Pick<DemoLayout, 'rows' | 'columns' | 'capacity'> & Partial<Pick<DemoLayout, 'size'>>;
  seats: MockSeat[];
  seatsById: Map<string, MockSeat>;
  /** 0 for a new screen without seats yet. */
  layoutVersion: number;
  layoutSavedAt: string;
  /** Null for the layouts the cinemas started with. */
  layoutSavedBy: string | null;
}

export interface MockCinema {
  id: string;
  /** Replaced, never changed in place, when the back office edits the cinema. */
  demo: DemoCinema;
  city: DemoCity;
  /** The newest version of each screen. */
  screens: MockScreen[];
  /** Formats of its active screens, in FORMAT_ORDER. */
  formats: FilmFormat[];
  /** The price list (docs/01 AD-05). */
  prices: DemoPrice[];
  isActive: boolean;
}

export interface MockFilm {
  id: string;
  /** Replaced, never changed in place, when the back office edits the film. */
  demo: DemoFilm;
  /** Release date in Tunisia (YYYY-MM-DD). */
  releaseDate: string;
  genres: DemoGenre[];
  isPublished: boolean;
  source: FilmSource;
  tmdbId: number | null;
  importedAt: string | null;
  /**
   * The film as last saved in the back office: titles and synopses by language, people, media
   * links. Null for a demo film nobody has edited, which shows its original title everywhere and
   * its generated poster. `demo` is kept in step with it.
   */
  input: FilmInput | null;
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
  /** End plus the cinema's cleaning minutes (BR-07). */
  blockedUntil: string;
  format: FilmFormat;
  audioLanguage: string;
  subtitleLanguage: string | null;
  version: Version;
  status: ShowtimeStatus;
  /** Generated showtimes start with believable sales; ones made in the back office start empty. */
  seeded: boolean;
}

export interface Catalogue {
  today: string;
  cities: readonly DemoCity[];
  genres: readonly DemoGenre[];
  cinemas: MockCinema[];
  cinemaBySlug: Map<string, MockCinema>;
  films: MockFilm[];
  filmBySlug: Map<string, MockFilm>;
  /** From today on, in start order: what customers can see. */
  showtimes: MockShowtime[];
  /** The programme already played, HISTORY_DAYS days before today, in start order. */
  past: MockShowtime[];
  /** Both lists. */
  showtimeById: Map<string, MockShowtime>;
}

const tunisClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tunis',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function localMinutes(iso: string): number {
  const [hours = 0, minutes = 0] = tunisClock.format(new Date(iso)).split(':').map(Number);
  return hours * 60 + minutes;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Formats of the cinema's active screens, in FORMAT_ORDER. */
export function cinemaFormats(screens: readonly MockScreen[]): FilmFormat[] {
  return FORMAT_ORDER.filter((format) =>
    screens.some(
      (screen) => screen.isActive && screen.layoutVersion > 0 && screen.formats.includes(format),
    ),
  );
}

function buildScreen(
  cinema: DemoCinema,
  cinemaId: string,
  index: number,
  startedAt: string,
): MockScreen {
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
    cinemaId,
    name: demo.name,
    formats: demo.formats,
    isActive: true,
    layout,
    seats,
    seatsById: new Map(seats.map((seat) => [seat.id, seat])),
    layoutVersion: 1,
    layoutSavedAt: startedAt,
    layoutSavedBy: null,
  };
}

function byStart(a: MockShowtime, b: MockShowtime): number {
  return a.startsAtMs - b.startsAtMs || a.cinema.demo.slug.localeCompare(b.cinema.demo.slug);
}

/** The demo showtimes of `days` days from `startDate`, in start order. */
function demoShowtimes(
  today: string,
  startDate: string,
  days: number,
  filmBySlug: ReadonlyMap<string, MockFilm>,
  cinemaBySlug: ReadonlyMap<string, MockCinema>,
): MockShowtime[] {
  return generateShowtimes({ startDate, days, firstDay: daysBetween(today, startDate) })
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
        blockedUntil: demo.blockedUntil,
        format: demo.format,
        audioLanguage: demo.audioLanguage,
        subtitleLanguage: demo.subtitleLanguage,
        version: demo.audioLanguage === film.demo.originalLanguage ? 'original' : 'dubbed',
        status: 'scheduled',
        seeded: true,
      };
    })
    .sort(byStart);
}

/** Adds a showtime made in the back office to the catalogue, in start order. */
export function addShowtime(catalogue: Catalogue, showtime: MockShowtime): void {
  const index = catalogue.showtimes.findIndex((other) => byStart(showtime, other) < 0);
  if (index === -1) catalogue.showtimes.push(showtime);
  else catalogue.showtimes.splice(index, 0, showtime);
  catalogue.showtimeById.set(showtime.id, showtime);
}

export function buildCatalogue(today: string): Catalogue {
  const cityBySlug = new Map(CITIES.map((city) => [city.slug, city]));
  const genreBySlug = new Map(GENRES.map((genre) => [genre.slug, genre]));

  // The demo cinemas opened with their first layouts 90 days before the data is used.
  const startedAt = `${addDays(today, -90)}T09:00:00.000Z`;
  const cinemas = CINEMAS.map((demo): MockCinema => {
    const city = cityBySlug.get(demo.city);
    if (!city) throw new Error(`Unknown city ${demo.city}`);
    const id = deterministicUuid(`cinema|${demo.slug}`);
    const screens = demo.screens.map((_, index) => buildScreen(demo, id, index, startedAt));
    return {
      id,
      demo,
      city,
      screens,
      formats: cinemaFormats(screens),
      prices: demo.prices.map((price) => ({ ...price })),
      isActive: true,
    };
  });
  const cinemaBySlug = new Map(cinemas.map((cinema) => [cinema.demo.slug, cinema]));

  const films = FILMS.map((demo): MockFilm => ({
    id: deterministicUuid(`film|${demo.slug}`),
    demo,
    releaseDate: addDays(today, demo.releaseOffsetDays),
    genres: demo.genres.flatMap((slug) => genreBySlug.get(slug) ?? []),
    isPublished: true,
    source: 'manual',
    tmdbId: null,
    importedAt: null,
    input: null,
  }));
  const filmBySlug = new Map(films.map((film) => [film.demo.slug, film]));

  const showtimes = demoShowtimes(today, today, SHOWTIME_DAYS_AHEAD, filmBySlug, cinemaBySlug);
  const past = demoShowtimes(
    today,
    addDays(today, -HISTORY_DAYS),
    HISTORY_DAYS,
    filmBySlug,
    cinemaBySlug,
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
    past,
    showtimeById: new Map([...past, ...showtimes].map((showtime) => [showtime.id, showtime])),
  };
}

/* ---------- Films as the back office saved them ---------- */

/** The first value with text in it. */
export function firstText(...values: (string | null | undefined)[]): string | undefined {
  return values.find((value): value is string => value != null && value.trim() !== '');
}

/** The film's title in a language: as saved in the back office, else English, else the original. */
export function filmTitle(film: MockFilm, locale: Locale): string {
  const texts = film.input?.texts;
  return firstText(texts?.[locale].title, texts?.en.title) ?? film.demo.originalTitle;
}

/** The synopsis in a language, else English (BR-16). */
export function filmSynopsis(film: MockFilm, locale: Locale): string {
  const texts = film.input?.texts;
  if (!texts) return pickLocalized(film.demo.synopsis, locale);
  return firstText(texts[locale].synopsis, texts.en.synopsis) ?? '';
}

/** A typed poster link, else the generated poster. */
export function filmPosterUrl(film: MockFilm): string {
  return film.input?.posterUrl ?? `/media/posters/${film.demo.slug}.svg`;
}

export function filmBackdropUrl(film: MockFilm): string {
  return film.input?.backdropUrl ?? `/media/backdrops/${film.demo.slug}.svg`;
}

const POSTER_COLORS: readonly (readonly [string, string])[] = [
  ['#C8323C', '#2A0A10'],
  ['#E0904A', '#3A1608'],
  ['#5AA9E6', '#1B2A55'],
  ['#8FBF6A', '#1E3320'],
  ['#B07CE0', '#2E1450'],
  ['#E8C25A', '#3A2A08'],
];
const POSTER_MOTIFS: readonly PosterMotif[] = [
  'orb',
  'rays',
  'grid',
  'bars',
  'waves',
  'arch',
  'diamond',
  'dunes',
];

/**
 * The demo record of a film saved in the back office, kept in step with the saved form so every
 * page shows the same runtime, people and dates. A new film gets a generated poster.
 */
export function demoFromInput(
  input: FilmInput,
  slug: string,
  today: string,
  previous?: DemoFilm,
): DemoFilm {
  const names = (role: FilmCredit['role']) =>
    input.credits.filter((credit) => credit.role === role).map((credit) => credit.name);
  const hash = hashString(slug);
  const synopsis = (locale: Locale) =>
    firstText(input.texts[locale].synopsis, input.texts.en.synopsis) ?? '';
  return {
    slug,
    originalTitle: input.originalTitle,
    originalLanguage: input.originalLanguage,
    year: input.year,
    releaseOffsetDays: daysBetween(today, input.releaseDate),
    runtimeMinutes: input.runtimeMinutes,
    ageRating: input.ageRating,
    genres: [...input.genres],
    directors: names('director'),
    cast: names('cast'),
    synopsis: { fr: synopsis('fr'), ar: synopsis('ar'), en: synopsis('en'), de: synopsis('de') },
    poster: previous?.poster ?? {
      colors: POSTER_COLORS[hash % POSTER_COLORS.length] ?? ['#C8323C', '#2A0A10'],
      motif: POSTER_MOTIFS[hash % POSTER_MOTIFS.length] ?? 'orb',
    },
    demoRating: previous?.demoRating ?? { average: 0, count: 0 },
  };
}

/** The back-office form of a film: as last saved, or made from the demo record. */
export function filmInputOf(film: MockFilm): FilmInput {
  if (film.input) return { ...film.input, isPublished: film.isPublished };
  const { demo } = film;
  const text = (locale: Locale) => ({ title: demo.originalTitle, synopsis: demo.synopsis[locale] });
  return {
    originalTitle: demo.originalTitle,
    originalLanguage: demo.originalLanguage,
    year: demo.year,
    releaseDate: film.releaseDate,
    runtimeMinutes: demo.runtimeMinutes,
    ageRating: demo.ageRating,
    genres: [...demo.genres],
    texts: { fr: text('fr'), ar: text('ar'), en: text('en'), de: text('de') },
    credits: [
      ...demo.directors.map((name) => ({ role: 'director' as const, name, character: null })),
      ...demo.cast.map((name) => ({ role: 'cast' as const, name, character: null })),
    ],
    posterUrl: null,
    backdropUrl: null,
    trailerUrl: null,
    isPublished: film.isPublished,
  };
}
