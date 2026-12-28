/** Shapes of the demo data. They follow the tables of docs/03 so the database seed (phase B1) can use them. */
import type { AgeRating, FilmFormat, LocalizedText, SeatType } from '@smart-cinema/shared';

export interface DemoGenre {
  /** genres.slug, e.g. `sci-fi`. */
  slug: string;
  name: LocalizedText;
}

/** Room sizes used by the demo screens; each one has a seat layout in `layouts.ts`. */
export type LayoutSize = 'xl' | 'l' | 'm' | 's' | '4dx';

export interface DemoScreen {
  /** screens.name, unique per cinema, e.g. "Salle 1". */
  name: string;
  /** Formats this screen can show. */
  formats: readonly FilmFormat[];
  layout: LayoutSize;
}

export interface DemoPrice {
  format: FilmFormat;
  seatType: SeatType;
  priceTnd: number;
}

/** A city with its name in the 4 languages (`cities` and `city_translations`). */
export interface DemoCity {
  slug: string;
  name: LocalizedText;
}

export interface DemoCinema {
  slug: string;
  name: string;
  /** City slug, one of CITIES. */
  city: string;
  address: string;
  /** Deliberately invalid placeholder number (Tunisian numbers never start with 0 after +216). */
  phone: string;
  /** Approximate, city-level coordinates for map links. */
  latitude: number;
  longitude: number;
  preshowMinutes: number;
  cleaningMinutes: number;
  screens: readonly DemoScreen[];
  prices: readonly DemoPrice[];
}

/** One seat of a layout, as in the `seats` table (docs/03 §3). */
export interface DemoSeat {
  rowLabel: string;
  seatNumber: number;
  /** 0 is the front row, nearest the screen. */
  gridRow: number;
  /** Position in the grid; empty columns are aisles. A couple seat takes 2 columns. */
  gridCol: number;
  type: SeatType;
  capacity: 1 | 2;
}

export interface DemoLayout {
  size: LayoutSize;
  rows: number;
  columns: number;
  seats: readonly DemoSeat[];
  /** Sum of seat capacities (showtimes.capacity). */
  capacity: number;
}

export type PosterMotif = 'orb' | 'rays' | 'grid' | 'bars' | 'waves' | 'arch' | 'diamond' | 'dunes';

export interface DemoFilm {
  /** films.slug, e.g. `inception-2010`. */
  slug: string;
  originalTitle: string;
  originalLanguage: string;
  /** Production year (films.year), shown with the title. */
  year: number;
  /** Release date relative to the day the data is used: negative is already out ("now showing"). */
  releaseOffsetDays: number;
  runtimeMinutes: number;
  ageRating: AgeRating;
  /** Genre slugs. */
  genres: readonly string[];
  directors: readonly string[];
  /** Main cast in billing order; empty for animated films. */
  cast: readonly string[];
  synopsis: LocalizedText;
  /** Generated placeholder poster: no copyrighted images are stored (docs/01 §8). */
  poster: { colors: readonly [string, string]; motif: PosterMotif };
  /** Target average and count for the seeded demo ratings. */
  demoRating: { average: number; count: number };
}

export interface DemoShowtime {
  /** Stable uuid derived from the cinema, screen, date and start time. */
  id: string;
  filmSlug: string;
  cinemaSlug: string;
  screenName: string;
  /** Day of the showtime in Africa/Tunis (YYYY-MM-DD). */
  date: string;
  /** ISO 8601 times in UTC. */
  startsAt: string;
  /** startsAt + pre-show + runtime. */
  endsAt: string;
  /** endsAt + cleaning: the screen is busy until then. */
  blockedUntil: string;
  format: FilmFormat;
  /** `en` for the original version, `fr` for the French-dubbed version. */
  audioLanguage: 'en' | 'fr';
  /** `fr` for VOSTFR (original with French subtitles); null when dubbed. */
  subtitleLanguage: 'fr' | null;
  layout: LayoutSize;
  capacity: number;
}
