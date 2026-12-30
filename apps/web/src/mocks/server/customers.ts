/**
 * What the mock API keeps for customers between visits (accounts, bookings, ratings, watchlist and
 * feedback), saved in the browser's storage so a reload keeps them, as a database would. Bookings
 * keep a snapshot of their showtime: the catalogue only covers the coming 14 days, and past
 * bookings must still show.
 *
 * On first use, the demo customers of `@smart-cinema/demo-data` are created with bookings around
 * today. Their passwords are hashed in the background; `ready` resolves when that is done.
 */
import {
  addDays,
  DEMO_CUSTOMERS,
  DEMO_STAFF,
  demoRegulars,
  deterministicUuid,
  tunisLocalToUtc,
  type DemoBooking,
} from '@smart-cinema/demo-data';
import {
  CANCELLATION_CUTOFF_HOURS,
  type CancelReason,
  type CardBrand,
  STAFF_INVITE_LINK_HOURS,
  type FeedbackReason,
  type FeedbackStatus,
  type FilmFormat,
  type SeatType,
  type Version,
} from '@smart-cinema/shared';

import { emptyAccounts, type AccountsState, type StoredUser } from './accounts';
import type { Catalogue, MockCinema, MockScreen, MockSeat, MockShowtime } from './catalogue';
import type { KeyValueStore } from './MockServer';

export const CUSTOMERS_KEY = 'sc-mock-customers';
const STATE_VERSION = 2;

export interface StoredBookingSeat {
  id: string;
  row: string;
  number: number;
  type: SeatType;
  capacity: 1 | 2;
  priceTnd: number;
}

export interface StoredBooking {
  id: string;
  userId: string;
  reference: string;
  ticketCode: string;
  createdAt: string;
  /** The catalogue showtime, while it is in the catalogue. */
  showtimeId: string;
  film: string;
  cinema: string;
  screen: string;
  format: FilmFormat;
  startsAt: string;
  endsAt: string;
  audioLanguage: string;
  subtitleLanguage: string | null;
  version: Version;
  seats: StoredBookingSeat[];
  totalTnd: number;
  status: 'confirmed' | 'cancelled';
  checkedInAt: string | null;
  cancelledAt: string | null;
  cancelReason: CancelReason | null;
  refundTnd: number | null;
  feedback: {
    score: number;
    reasons: FeedbackReason[];
    comment: string | null;
    createdAt: string;
    /** How the cinema handled it (AD-09); new when missing. */
    status?: FeedbackStatus;
    managerNote?: string | null;
    /** The staff member who last changed the status or the note. */
    handledBy?: string | null;
    handledAt?: string | null;
  } | null;
  idempotencyKey: string | null;
  checkoutId: string | null;
  /** The card it was paid with; missing for the demo bookings (Visa ending 4242). */
  card?: { brand: CardBrand; last4: string };
  /** The staff member who checked it in, or who cancelled it (or its showtime). */
  checkedInBy?: string | null;
  cancelledBy?: string | null;
}

export interface StoredRating {
  userId: string;
  film: string;
  stars: number;
  review: string | null;
}

export interface StoredWatchItem {
  userId: string;
  film: string;
  addedAt: string;
}

export interface CustomerState extends AccountsState {
  version: number;
  bookings: StoredBooking[];
  ratings: StoredRating[];
  watchlist: StoredWatchItem[];
}

const REFERENCE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newReference(taken: (reference: string) => boolean): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = [...bytes]
      .map((b) => REFERENCE_LETTERS.charAt(b % REFERENCE_LETTERS.length))
      .join('');
    const reference = `SC-${code}`;
    if (!taken(reference)) return reference;
  }
}

export function newTicketCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function stableReference(key: string): string {
  const hex = deterministicUuid(`reference|${key}`).replaceAll('-', '');
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += REFERENCE_LETTERS.charAt(
      parseInt(hex.slice(i * 2, i * 2 + 2), 16) % REFERENCE_LETTERS.length,
    );
  }
  return `SC-${code}`;
}

/** Seats next to each other near the middle of a row two thirds back, then couple seats. */
function pickSeats(screen: MockScreen, standard: number, couple: number): MockSeat[] {
  const { rows, columns } = screen.layout;
  const target = Math.round((rows - 1) * 0.65);
  const byRow = [...new Set(screen.seats.map((s) => s.gridRow))].sort(
    (a, b) => Math.abs(a - target) - Math.abs(b - target) || b - a,
  );
  const block = (type: SeatType, count: number): MockSeat[] => {
    if (count === 0) return [];
    for (const row of byRow) {
      const seats = screen.seats
        .filter((s) => s.gridRow === row && s.type === type)
        .sort((a, b) => a.gridCol - b.gridCol);
      let best: MockSeat[] | null = null;
      let bestDistance = Infinity;
      for (let i = 0; i + count <= seats.length; i++) {
        const run = seats.slice(i, i + count);
        const centre = ((run[0]?.gridCol ?? 0) + (run.at(-1)?.gridCol ?? 0)) / 2;
        const distance = Math.abs(centre - columns / 2);
        if (distance < bestDistance) {
          best = run;
          bestDistance = distance;
        }
      }
      if (best) return best;
    }
    return [];
  };
  return [...block('standard', standard), ...block('couple', couple)];
}

function priceOf(cinema: MockCinema, format: FilmFormat, type: SeatType): number {
  return cinema.prices.find((p) => p.format === format && p.seatType === type)?.priceTnd ?? 0;
}

function minutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

/** The past showtime of the demo programme a demo booking names with its screen, day and time. */
function pastShowtime(catalogue: Catalogue, booking: DemoBooking): MockShowtime | undefined {
  if (booking.when === 'soon' || booking.when.day >= 0 || !booking.screen) return undefined;
  const date = addDays(catalogue.today, booking.when.day);
  const start = minutes(booking.when.time);
  return catalogue.past.find(
    (s) =>
      s.date === date &&
      s.localStart === start &&
      s.cinema.demo.slug === booking.cinema &&
      s.screen.name === booking.screen,
  );
}

/** A real showtime for an upcoming demo booking, closest to what the demo data asks for. */
function findShowtime(
  catalogue: Catalogue,
  booking: DemoBooking,
  now: number,
): MockShowtime | undefined {
  const film = catalogue.filmBySlug.get(booking.film);
  const cinema = catalogue.cinemaBySlug.get(booking.cinema);
  const upcoming = catalogue.showtimes.filter((s) => s.startsAtMs > now + 20 * 60_000);
  if (booking.when === 'soon') {
    const cutoff = now + CANCELLATION_CUTOFF_HOURS * 3_600_000;
    const soon = upcoming.filter((s) => s.startsAtMs < cutoff);
    return (
      soon.find((s) => s.film === film && s.cinema === cinema) ??
      soon.find((s) => s.cinema === cinema) ??
      soon[0]
    );
  }
  const date = addDays(catalogue.today, booking.when.day);
  const from = minutes(booking.when.time);
  const later = upcoming.filter((s) => s.date > date || (s.date === date && s.localStart >= from));
  return (
    later.find((s) => s.film === film && s.cinema === cinema && s.format === booking.format) ??
    later.find((s) => s.film === film && s.cinema === cinema) ??
    later.find((s) => s.film === film)
  );
}

/** The id of the demo manager of a cinema (by slug). */
function managerOf(catalogue: Catalogue, cinemaSlug: string): string | null {
  const manager = DEMO_STAFF.find(
    (staff) => staff.role === 'cinema_manager' && staff.cinema === cinemaSlug,
  );
  return manager && catalogue.cinemaBySlug.has(cinemaSlug)
    ? deterministicUuid(`staff|${manager.key}`)
    : null;
}

function demoBooking(
  catalogue: Catalogue,
  userId: string,
  customerKey: string,
  demo: DemoBooking,
  now: number,
): StoredBooking | null {
  const key = `${customerKey}|${demo.key}`;
  const upcoming = demo.when === 'soon' || demo.when.day >= 0;
  let snapshot: Omit<
    StoredBooking,
    | 'id'
    | 'userId'
    | 'reference'
    | 'ticketCode'
    | 'createdAt'
    | 'seats'
    | 'totalTnd'
    | 'status'
    | 'checkedInAt'
    | 'cancelledAt'
    | 'cancelReason'
    | 'refundTnd'
    | 'feedback'
    | 'idempotencyKey'
    | 'checkoutId'
  >;
  let screen: MockScreen | undefined;
  let cinema: MockCinema | undefined;
  const past = upcoming ? undefined : pastShowtime(catalogue, demo);

  if (upcoming) {
    const showtime = findShowtime(catalogue, demo, now);
    if (!showtime) return null;
    screen = showtime.screen;
    cinema = showtime.cinema;
    snapshot = {
      showtimeId: showtime.id,
      film: showtime.film.demo.slug,
      cinema: cinema.demo.slug,
      screen: screen.name,
      format: showtime.format,
      startsAt: showtime.startsAt,
      endsAt: showtime.endsAt,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
    };
  } else if (past) {
    const showtime = past;
    screen = showtime.screen;
    cinema = showtime.cinema;
    snapshot = {
      showtimeId: showtime.id,
      film: showtime.film.demo.slug,
      cinema: cinema.demo.slug,
      screen: screen.name,
      format: showtime.format,
      startsAt: showtime.startsAt,
      endsAt: showtime.endsAt,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
    };
  } else {
    const film = catalogue.filmBySlug.get(demo.film);
    cinema = catalogue.cinemaBySlug.get(demo.cinema);
    screen = cinema?.screens.find((s) => s.formats.includes(demo.format));
    if (!film || !cinema || !screen || demo.when === 'soon') return null;
    const date = addDays(catalogue.today, demo.when.day);
    const start = tunisLocalToUtc(date, minutes(demo.when.time));
    const end = new Date(
      start.getTime() + (cinema.demo.preshowMinutes + film.demo.runtimeMinutes) * 60_000,
    );
    snapshot = {
      showtimeId: deterministicUuid(`demo-showtime|${key}`),
      film: film.demo.slug,
      cinema: cinema.demo.slug,
      screen: screen.name,
      format: demo.format,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      audioLanguage: 'en',
      subtitleLanguage: 'fr',
      version: 'original',
    };
  }

  const seats = pickSeats(screen, demo.standardSeats, demo.coupleSeats ?? 0).map((seat) => ({
    id: seat.id,
    row: seat.row,
    number: seat.number,
    type: seat.type,
    capacity: seat.capacity,
    priceTnd: priceOf(cinema, snapshot.format, seat.type),
  }));
  if (!seats.length) return null;
  const totalTnd = seats.reduce((sum, seat) => sum + seat.priceTnd, 0);
  const startsAt = Date.parse(snapshot.startsAt);
  const endsAt = Date.parse(snapshot.endsAt);
  const atNoon = (day: number) => tunisLocalToUtc(addDays(catalogue.today, day), 12 * 60);

  return {
    ...snapshot,
    id: deterministicUuid(`booking|${key}`),
    userId,
    reference: stableReference(key),
    ticketCode: deterministicUuid(`ticket|${key}`).replaceAll('-', ''),
    createdAt: new Date(Math.min(now, startsAt) - 3 * 86_400_000).toISOString(),
    seats,
    totalTnd,
    status: demo.cancelled ? 'cancelled' : 'confirmed',
    checkedInAt: demo.checkedIn ? new Date(startsAt - 15 * 60_000).toISOString() : null,
    cancelledAt: demo.cancelled ? atNoon(demo.cancelled.day).toISOString() : null,
    cancelReason: demo.cancelled?.by ?? null,
    refundTnd: demo.cancelled ? totalTnd : null,
    feedback: demo.feedback
      ? {
          score: demo.feedback.score,
          reasons: [...demo.feedback.reasons],
          comment: demo.feedback.comment ?? null,
          createdAt: new Date(endsAt + 2 * 3_600_000).toISOString(),
          ...(demo.feedback.handled
            ? {
                status: demo.feedback.handled.status,
                managerNote: demo.feedback.handled.note ?? null,
                handledBy: managerOf(catalogue, snapshot.cinema),
                handledAt: new Date(endsAt + 26 * 3_600_000).toISOString(),
              }
            : {}),
        }
      : null,
    idempotencyKey: null,
    checkoutId: null,
  };
}

/** The demo customers, with passwords still to hash. */
export function demoState(catalogue: Catalogue, now: number): CustomerState {
  const state: CustomerState = {
    ...emptyAccounts(),
    version: STATE_VERSION,
    bookings: [],
    ratings: [],
    watchlist: [],
  };
  const createdAt = new Date(now - 30 * 86_400_000).toISOString();
  for (const demo of [...DEMO_CUSTOMERS, ...demoRegulars(catalogue.today)]) {
    const user: StoredUser = {
      id: deterministicUuid(`user|${demo.key}`),
      email: demo.email,
      firstName: demo.firstName,
      lastName: demo.lastName,
      passwordHash: '',
      salt: '',
      language: demo.language,
      theme: 'dark',
      verified: demo.emailVerified,
      genres: [...demo.favouriteGenres],
      createdAt,
      deleted: false,
    };
    state.users.push(user);
    demo.watchlist.forEach((film, index) => {
      state.watchlist.push({
        userId: user.id,
        film,
        addedAt: new Date(now - (index + 1) * 86_400_000).toISOString(),
      });
    });
    for (const rating of demo.ratings) {
      state.ratings.push({
        userId: user.id,
        film: rating.film,
        stars: rating.stars,
        review: rating.review ?? null,
      });
    }
    for (const booking of demo.bookings) {
      const stored = demoBooking(catalogue, user.id, demo.key, booking, now);
      if (stored) state.bookings.push(stored);
    }
  }
  addDemoStaff(state, catalogue, now);
  return state;
}

/** HH:MM → minutes after midnight. */
function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Adds the demo staff of `@smart-cinema/demo-data` that are missing (state saved before they
 * existed gets them too). Invited ones get their invitation link and no password; the others get
 * the demo password with the customers. Returns whether anything was added.
 */
export function addDemoStaff(state: AccountsState, catalogue: Catalogue, now: number): boolean {
  let added = false;
  const createdAt = new Date(now - 30 * 86_400_000).toISOString();
  for (const demo of DEMO_STAFF) {
    if (state.users.some((user) => user.email === demo.email)) continue;
    const cinema = demo.cinema ? catalogue.cinemaBySlug.get(demo.cinema) : undefined;
    const user: StoredUser = {
      id: deterministicUuid(`staff|${demo.key}`),
      email: demo.email,
      firstName: demo.firstName,
      lastName: demo.lastName,
      passwordHash: '',
      salt: '',
      language: demo.language,
      theme: 'dark',
      verified: true,
      genres: [],
      createdAt,
      deleted: false,
      role: demo.role,
      cinemaId: cinema?.id ?? null,
      disabledAt: demo.disabled
        ? tunisLocalToUtc(addDays(catalogue.today, -2), minutesOf('10:02')).toISOString()
        : null,
    };
    state.users.push(user);
    if (demo.invited) {
      const sent = tunisLocalToUtc(
        addDays(catalogue.today, -demo.invited.daysAgo),
        minutesOf(demo.invited.time),
      ).getTime();
      state.links.push({
        token: newTicketCode(),
        userId: user.id,
        type: 'invite',
        createdAt: sent,
        expiresAt: sent + STAFF_INVITE_LINK_HOURS * 3_600_000,
        used: false,
      });
    }
    added = true;
  }
  return added;
}

/** Reads the saved state; anything unreadable or from an older version starts over. */
export function loadCustomerState(storage: KeyValueStore): CustomerState | null {
  try {
    const saved = JSON.parse(storage.getItem(CUSTOMERS_KEY) ?? 'null') as CustomerState | null;
    if (saved?.version !== STATE_VERSION || !Array.isArray(saved.users)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function saveCustomerState(storage: KeyValueStore, state: CustomerState): void {
  storage.setItem(CUSTOMERS_KEY, JSON.stringify(state));
}
