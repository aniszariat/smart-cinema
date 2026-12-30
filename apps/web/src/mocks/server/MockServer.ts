/**
 * The mock API's server side: answers the guest and customer endpoints from the demo data and keeps
 * state that follows docs/04 (holds, the 8-minute timer, the 10-person limit, one checkout per
 * visitor, expiry, claim, payment with its confirmation code, cancellation) and docs/05 (recommendations, assistant limits).
 * Every answer has the contract's shape; the handlers check it again before sending.
 *
 * The browser tab is one guest visitor, who may sign in. Holds live in memory, so a reload starts
 * fresh, like a page close that released the seats (docs/04 §6). Accounts, bookings, ratings,
 * watchlist and feedback are saved (see customers.ts), as is the assistant's daily count.
 */
import { DEMO_CUSTOMER_PASSWORD, deterministicUuid, tunisToday } from '@smart-cinema/demo-data';
import {
  AI_CUSTOMER_DAILY_LIMIT,
  AI_GUEST_DAILY_LIMIT,
  ALMOST_FULL_SHARE,
  type AssistantReply,
  type AssistantShowtime,
  type AssistantStatus,
  type Booking,
  CANCELLATION_CUTOFF_HOURS,
  type CardBrand,
  type Checkout,
  type CheckoutStatus,
  type Cinema,
  type CinemaDetail,
  type CinemaRef,
  type CodeChannel,
  DECLINED_TEST_CARD_NUMBER,
  FEEDBACK_WINDOW_DAYS,
  type FilmDetail,
  type FilmStatus,
  type FilmSummary,
  findBestSeats,
  type Genre,
  HOLD_MINUTES,
  type Locale,
  maskEmail,
  maskPhone,
  MAX_PEOPLE_PER_BOOKING,
  type Me,
  type MyFilms,
  type MyRating,
  normalizeForSearch,
  PAYMENT_CODE_ATTEMPTS,
  PAYMENT_CODE_MINUTES,
  PAYMENT_CODE_RESEND_SECONDS,
  PAYMENT_CODES_PER_CARD,
  PAYMENT_HOLD_EXTENSION_SECONDS,
  type PaymentChallengeAnswer,
  peopleCount,
  pickLocalized,
  type Recommendations,
  type SeatMap,
  type Showtime,
  type ShowtimeDetail,
  testCardBrand,
  type WatchlistItem,
} from '@smart-cinema/shared';
import type {
  assistantChatBodySchema,
  cinemaShowtimesQuerySchema,
  createCheckoutBodySchema,
  feedbackBodySchema,
  filmListQuerySchema,
  filmShowtimesQuerySchema,
  rateFilmBodySchema,
  recommendationsQuerySchema,
  registerBodySchema,
  startPaymentBodySchema,
  updateMeBodySchema,
} from '@smart-cinema/shared';
import type { z } from 'zod';

import { mockRealtimeHub, type MockRealtimeHub } from '../realtime/hub';
import { MockAccounts, type MockEmail, type StoredUser } from './accounts';
import { scriptedReply, type AssistantBooking } from './assistant';
import { bookingCalendar } from './calendar';
import { AdminMock } from './admin/AdminMock';
import {
  buildCatalogue,
  filmBackdropUrl,
  filmPosterUrl,
  filmSynopsis,
  filmTitle,
  FORMAT_ORDER,
  type Catalogue,
  type MockCinema,
  type MockFilm,
  type MockSeat,
  type MockShowtime,
} from './catalogue';
import {
  type CustomerState,
  demoState,
  loadCustomerState,
  newReference,
  newTicketCode,
  saveCustomerState,
  type StoredBooking,
} from './customers';
import { MockApiError, notFound } from './errors';
import { effectiveState, OTHER_VISITOR, SeatInventory, type SeatState } from './inventory';
import { hasTaste, recommend, similarFilms, type Taste } from './recommend';

type FilmListQuery = z.output<typeof filmListQuerySchema>;
type FilmShowtimesQuery = z.output<typeof filmShowtimesQuerySchema>;
type CinemaShowtimesQuery = z.output<typeof cinemaShowtimesQuerySchema>;
type RecommendationsQuery = z.output<typeof recommendationsQuerySchema>;
type CreateCheckoutBody = z.output<typeof createCheckoutBodySchema>;
type ChatBody = z.output<typeof assistantChatBodySchema>;
type RegisterBody = z.output<typeof registerBodySchema>;
type UpdateMeBody = z.output<typeof updateMeBodySchema>;
type StartPaymentBody = z.output<typeof startPaymentBodySchema>;
type RateBody = z.output<typeof rateFilmBodySchema>;
type FeedbackBody = z.output<typeof feedbackBodySchema>;

/** Who is asking: a signed-in customer, or null for the guest. */
export type Viewer = StoredUser | null;

/** A one-off problem for the next payment, set with the dev controls (docs/02 §8.3). */
export type PaymentTrouble = 'price-changed' | 'sales-closed';

/** Where the mock keeps what must survive a reload (customers, the assistant's daily count). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface MockSettings {
  /** Hold length; shortened in tests and with the dev controls. */
  holdSeconds: number;
  /** Simulated other visitors on open seat maps. */
  visitors: boolean;
  /** Whether the assistant is configured (AI-07). */
  assistant: boolean;
  /** Access token lifetime; shortened in tests to try the silent refresh. */
  accessSeconds: number;
  /** Whether a TMDB key is set: the back office offers the import only then. */
  tmdb: boolean;
}

export interface MockServerOptions extends Partial<MockSettings> {
  now?: () => number;
  /** Randomness of the simulated visitors. The starting occupancy is always seeded. */
  random?: () => number;
  storage?: KeyValueStore;
  hub?: MockRealtimeHub;
}

interface VisitorCheckout {
  id: string;
  showtimeId: string;
  seatIds: string[];
  expiresAt: number;
  status: CheckoutStatus;
  /** The customer it belongs to; null while it is the guest's (docs/04 §8). */
  userId: string | null;
  /** The one hold extension at payment happened (BR-18). */
  extended: boolean;
}

/** A confirmation code waiting for the customer (docs/03 `payment_challenges`). Memory only. */
interface PaymentChallengeState {
  id: string;
  checkoutId: string;
  channel: CodeChannel;
  code: string;
  codeExpiresAt: number;
  lastSentAt: number;
  sends: number;
  wrongAttempts: number;
  status: 'pending' | 'confirmed' | 'replaced' | 'locked';
  brand: CardBrand;
  last4: string;
  totalTnd: number;
}

function newPaymentCode(): string {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String(value % 1_000_000).padStart(6, '0');
}

const ASSISTANT_USAGE_KEY = 'sc-mock-assistant-usage';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Coming-soon films within this many days can be recommended (docs/05 §A2). */
const SOON_DAYS = 30;

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function bySeatOrder(a: MockSeat, b: MockSeat): number {
  return a.gridRow - b.gridRow || a.gridCol - b.gridCol;
}

export class MockServer {
  readonly catalogue: Catalogue;
  readonly settings: MockSettings;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly storage: KeyValueStore;
  private readonly hub: MockRealtimeHub;
  private readonly inventory: SeatInventory;
  private readonly checkouts = new Map<string, VisitorCheckout>();
  /** The latest challenge of each checkout. */
  private readonly challenges = new Map<string, PaymentChallengeState>();
  private loseNextSeat = false;
  private paymentTrouble: PaymentTrouble | null = null;
  /** Price rises per seat, by showtime (the dev control's "prices changed"). */
  private readonly priceRise = new Map<string, number>();
  private readonly closedSales = new Set<string>();
  private readonly nextVisitorMove = new Map<string, number>();
  private customers: CustomerState;
  readonly accounts: MockAccounts;
  /** The back office and door check-in. */
  readonly admin: AdminMock;
  /** Resolves once the demo customers' passwords are hashed. */
  ready: Promise<void>;

  constructor(options: MockServerOptions = {}) {
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.storage = options.storage ?? memoryStore();
    this.hub = options.hub ?? mockRealtimeHub;
    this.settings = {
      holdSeconds: options.holdSeconds ?? HOLD_MINUTES * 60,
      visitors: options.visitors ?? true,
      assistant: options.assistant ?? true,
      accessSeconds: options.accessSeconds ?? 15 * 60,
      tmdb: options.tmdb ?? true,
    };
    this.catalogue = buildCatalogue(tunisToday(new Date(this.now())));
    this.inventory = new SeatInventory(
      (showtimeId) =>
        this.customers.bookings
          .filter((b) => b.showtimeId === showtimeId && b.status === 'confirmed')
          .flatMap((b) => b.seats.map((seat) => seat.id)),
      (showtime, states) => {
        this.admin.adjustSeats(showtime, states);
      },
    );
    const saved = loadCustomerState(this.storage);
    this.customers = saved ?? demoState(this.catalogue, this.now());
    this.accounts = new MockAccounts({
      state: this.customers,
      save: () => {
        this.saveCustomers();
      },
      now: this.now,
      accessSeconds: this.settings.accessSeconds,
      cinemaName: (id) => this.catalogue.cinemas.find((c) => c.id === id)?.demo.name ?? null,
    });
    this.admin = new AdminMock({
      catalogue: this.catalogue,
      accounts: this.accounts,
      storage: this.storage,
      now: () => this.now(),
      customers: () => this.customers,
      saveCustomers: () => {
        this.saveCustomers();
      },
      seatStates: (showtime) => this.inventory.of(showtime, this.now()),
      setStates: (showtime, seats, state) => {
        this.setStates(showtime, seats, state);
      },
      releaseCheckouts: (showtime) => {
        this.releaseCheckouts(showtime);
      },
      priceOf: (showtime, seatType) => this.priceOf(showtime, seatType),
      tmdbEnabled: () => this.settings.tmdb,
    });
    this.ready = saved ? Promise.resolve() : this.hashDemoPasswords();
  }

  /** The demo accounts get the demo password; invited staff still have to choose theirs. */
  private async hashDemoPasswords(): Promise<void> {
    const invited = new Set(
      this.customers.links.filter((l) => l.type === 'invite' && !l.used).map((l) => l.userId),
    );
    for (const user of this.customers.users.filter(
      (u) => !u.passwordHash && !u.deleted && !invited.has(u.id),
    )) {
      await this.accounts.initPassword(user, DEMO_CUSTOMER_PASSWORD);
    }
    this.saveCustomers();
  }

  private saveCustomers(): void {
    saveCustomerState(this.storage, this.customers);
  }

  /**
   * Dev control: back to the demo customers, as on first use. Every session and hold ends, and so do
   * the payment problems set up with `armPaymentTrouble`.
   */
  async resetCustomers(): Promise<void> {
    this.customers = demoState(this.catalogue, this.now());
    this.accounts.replaceState(this.customers);
    this.inventory.clear();
    this.checkouts.clear();
    this.challenges.clear();
    this.paymentTrouble = null;
    this.priceRise.clear();
    this.closedSales.clear();
    this.ready = this.hashDemoPasswords();
    await this.ready;
  }

  /** The signed-in customer of a request's Authorization header, or null for a guest. */
  viewer(authorization: string | null): Viewer {
    if (!authorization) return null;
    const token = /^Bearer (.+)$/.exec(authorization)?.[1];
    if (!token) throw new MockApiError('UNAUTHENTICATED', 'Sign in again.');
    return this.accounts.userForToken(token);
  }

  /** Anyone signed in, customer or staff: for their own account (`/me`, password, language). */
  signedIn(authorization: string | null): StoredUser {
    const user = this.viewer(authorization);
    if (!user) throw new MockApiError('UNAUTHENTICATED', 'Sign in to continue.');
    return user;
  }

  /** The signed-in customer, required: staff accounts don't book, rate or keep a watchlist. */
  customer(authorization: string | null): StoredUser {
    const user = this.signedIn(authorization);
    if ((user.role ?? 'customer') !== 'customer') {
      throw new MockApiError('FORBIDDEN', 'Staff accounts can’t do this.');
    }
    return user;
  }

  /** The signed-in staff member, required. */
  staff(authorization: string | null): StoredUser {
    return this.admin.staff(this.signedIn(authorization));
  }

  /* ---------- Catalogue ---------- */

  cinemas(locale: Locale): Cinema[] {
    return this.catalogue.cinemas
      .filter((cinema) => cinema.isActive)
      .map((cinema) => this.cinemaView(cinema, locale));
  }

  cinema(slug: string, locale: Locale): CinemaDetail {
    const cinema = this.cinemaOr404(slug);
    const prices = [...cinema.prices].sort(
      (a, b) =>
        FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format) ||
        a.seatType.localeCompare(b.seatType),
    );
    return { ...this.cinemaView(cinema, locale), prices };
  }

  cinemaShowtimes(slug: string, query: CinemaShowtimesQuery, locale: Locale) {
    const cinema = this.cinemaOr404(slug);
    const upcoming = this.upcoming().filter((s) => s.cinema === cinema);
    const dates = [...new Set(upcoming.map((s) => s.date))];
    const date = query.date ?? dates[0] ?? null;
    const byFilm = new Map<MockFilm, MockShowtime[]>();
    for (const showtime of upcoming.filter((s) => s.date === date)) {
      byFilm.set(showtime.film, [...(byFilm.get(showtime.film) ?? []), showtime]);
    }
    const films = [...byFilm.entries()]
      .sort(
        ([a], [b]) =>
          b.releaseDate.localeCompare(a.releaseDate) || a.demo.slug.localeCompare(b.demo.slug),
      )
      .map(([film, showtimes]) => ({
        film: this.filmSummary(film, locale),
        showtimes: showtimes.map((s) => this.showtimeView(s)),
      }));
    return { dates, date, films };
  }

  genres(locale: Locale): Genre[] {
    return this.catalogue.genres
      .map((genre) => ({ slug: genre.slug, name: pickLocalized(genre.name, locale) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }

  films(query: FilmListQuery, locale: Locale): FilmSummary[] {
    const words = query.q ? normalizeForSearch(query.q).split(/\s+/).filter(Boolean) : [];
    const showtimeFilter =
      query.city !== undefined ||
      query.cinema !== undefined ||
      query.date !== undefined ||
      (query.format?.length ?? 0) > 0 ||
      (query.version?.length ?? 0) > 0;
    const upcoming = this.upcoming();

    const matches = (film: MockFilm): boolean => {
      if (this.filmStatus(film) !== query.status) return false;
      if (words.length) {
        const text = normalizeForSearch(
          [
            filmTitle(film, locale),
            film.demo.originalTitle,
            ...film.demo.directors,
            ...film.demo.cast,
          ].join(' '),
        );
        if (!words.every((word) => text.includes(word))) return false;
      }
      if (query.genre?.length && !film.genres.some((g) => query.genre?.includes(g.slug))) {
        return false;
      }
      if (!showtimeFilter) return true;
      return upcoming.some(
        (s) =>
          s.film === film &&
          (query.city === undefined || s.cinema.city.slug === query.city) &&
          (query.cinema === undefined || s.cinema.demo.slug === query.cinema) &&
          (query.date === undefined || s.date === query.date) &&
          (!query.format?.length || query.format.includes(s.format)) &&
          (!query.version?.length || query.version.includes(s.version)),
      );
    };

    const soon = query.status === 'coming_soon';
    return this.publishedFilms()
      .filter(matches)
      .sort((a, b) =>
        soon
          ? a.releaseDate.localeCompare(b.releaseDate)
          : b.releaseDate.localeCompare(a.releaseDate) || a.demo.slug.localeCompare(b.demo.slug),
      )
      .map((film) => this.filmSummary(film, locale));
  }

  film(slug: string, locale: Locale): FilmDetail {
    const film = this.filmOr404(slug);
    const person = (name: string) => ({ name, photoUrl: null });
    const credits = film.input?.credits;
    const people = (role: 'director' | 'producer') =>
      credits ? credits.filter((c) => c.role === role).map((c) => person(c.name)) : null;
    return {
      ...this.filmSummary(film, locale),
      tagline: null,
      synopsis: filmSynopsis(film, locale),
      originalLanguage: film.demo.originalLanguage,
      backdropUrl: filmBackdropUrl(film),
      trailerUrl: film.input?.trailerUrl ?? null,
      directors: people('director') ?? film.demo.directors.map(person),
      producers: people('producer') ?? [],
      cast: credits
        ? credits
            .filter((c) => c.role === 'cast')
            .map((c) => ({ ...person(c.name), character: c.character }))
        : film.demo.cast.map((name) => ({ ...person(name), character: null })),
    };
  }

  filmShowtimes(slug: string, query: FilmShowtimesQuery, locale: Locale) {
    const film = this.filmOr404(slug);
    const cinema = query.cinema === undefined ? undefined : this.cinemaOr404(query.cinema);
    const upcoming = this.upcoming().filter(
      (s) => s.film === film && (cinema === undefined || s.cinema === cinema),
    );
    const dates = [...new Set(upcoming.map((s) => s.date))];
    const date = query.date ?? dates[0] ?? null;
    const cinemas = this.catalogue.cinemas
      .map((c) => ({
        cinema: this.cinemaRef(c, locale),
        showtimes: upcoming
          .filter((s) => s.cinema === c && s.date === date)
          .map((s) => this.showtimeView(s)),
      }))
      .filter((group) => group.showtimes.length > 0);
    return { dates, date, cinemas };
  }

  showtime(id: string, locale: Locale): ShowtimeDetail {
    return this.showtimeDetail(this.showtimeOr404(id), locale);
  }

  seatMap(id: string, viewer: Viewer = null): SeatMap {
    this.sweep();
    const showtime = this.showtimeOr404(id);
    const now = this.now();
    const states = this.inventory.of(showtime, now);
    const active = this.activeCheckout(viewer);
    const { layout, seats } = showtime.screen;
    return {
      showtimeId: showtime.id,
      rows: layout.rows,
      columns: layout.columns,
      seats: seats.map((seat) => {
        const state = effectiveState(states.get(seat.id), now);
        const status =
          state.status === 'held' && state.holder === active?.id ? 'mine' : state.status;
        return { ...seat, status };
      }),
    };
  }

  /**
   * Personal picks for a customer with history or favourite genres (docs/05 §A1–§A4), else popular
   * films (§A5): tickets of the last 14 days, here a stable score from the demo data.
   */
  recommendations(
    query: RecommendationsQuery,
    locale: Locale,
    viewer: Viewer = null,
  ): Recommendations {
    const taste = viewer ? this.tasteOf(viewer) : null;
    if (taste && hasTaste(taste)) {
      const items = recommend(taste, {
        candidates: this.recommendable(),
        popularity: this.popularityRank(),
        genreName: (slug) => this.genreName(slug, locale),
        nextCinema: (film) =>
          this.upcoming().find((s) => s.film === film)?.cinema.demo.name ?? null,
        limit: query.limit,
      });
      return {
        personal: true,
        items: items.map(({ film, reason }) => ({ film: this.filmSummary(film, locale), reason })),
      };
    }
    const cinema =
      query.cinema === undefined ? undefined : this.catalogue.cinemaBySlug.get(query.cinema);
    const upcoming = this.upcoming();
    const showing = this.publishedFilms().filter((film) =>
      upcoming.some((s) => s.film === film && (cinema === undefined || s.cinema === cinema)),
    );
    const items = showing
      .sort(
        (a, b) => this.popularity(b) - this.popularity(a) || a.demo.slug.localeCompare(b.demo.slug),
      )
      .slice(0, query.limit)
      .map((film) => ({
        film: this.filmSummary(film, locale),
        reason: { kind: 'popular' as const, cinema: cinema ? cinema.demo.name : null },
      }));
    return { personal: false, items };
  }

  /** "You might also like" on a film page (docs/05 §A6). */
  similarFilms(slug: string, limit: number, locale: Locale) {
    const film = this.filmOr404(slug);
    return {
      items: similarFilms(film, this.recommendable(), limit).map((other) => ({
        film: this.filmSummary(other, locale),
        reason: { kind: 'similar' as const, film: film.demo.originalTitle },
      })),
    };
  }

  /* ---------- Checkouts (docs/04) ---------- */

  currentCheckout(locale: Locale, viewer: Viewer = null): Checkout | null {
    this.sweep();
    const active = this.activeCheckout(viewer);
    return active ? this.checkoutView(active, locale) : null;
  }

  createCheckout(body: CreateCheckoutBody, locale: Locale, viewer: Viewer = null): Checkout {
    this.sweep();
    const showtime = this.showtimeOr404(body.showtimeId);
    this.assertSalesOpen(showtime);
    const seats = this.seatsOr404(showtime, body.seatIds);
    const existing = this.activeCheckout(viewer);
    if (existing && !body.replaceExisting) {
      throw new MockApiError('ACTIVE_CHECKOUT_EXISTS', 'You are already holding seats.', {
        checkoutId: existing.id,
        showtimeId: existing.showtimeId,
      });
    }
    this.assertWithinLimit(seats);
    // The replaced checkout's seats count as free: both changes happen in one transaction.
    this.assertAvailable(showtime, seats, existing?.id);

    if (existing) this.endCheckout(existing, 'released');
    const checkout: VisitorCheckout = {
      id: crypto.randomUUID(),
      showtimeId: showtime.id,
      seatIds: [],
      expiresAt: this.now() + this.settings.holdSeconds * 1000,
      status: 'active',
      userId: viewer?.id ?? null,
      extended: false,
    };
    this.checkouts.set(checkout.id, checkout);
    this.hold(checkout, showtime, seats);
    return this.checkoutView(checkout, locale);
  }

  addSeats(checkoutId: string, seatIds: string[], locale: Locale): Checkout {
    this.sweep();
    const checkout = this.checkoutOr404(checkoutId);
    this.assertActive(checkout);
    const showtime = this.showtimeOr404(checkout.showtimeId);
    this.assertSalesOpen(showtime);
    const seats = this.seatsOr404(showtime, seatIds).filter(
      (s) => !checkout.seatIds.includes(s.id),
    );
    this.assertWithinLimit([...this.seatsOf(checkout), ...seats]);
    this.assertAvailable(showtime, seats, checkout.id);
    this.hold(checkout, showtime, seats);
    return this.checkoutView(checkout, locale);
  }

  removeSeat(checkoutId: string, seatId: string, locale: Locale): Checkout {
    this.sweep();
    const checkout = this.checkoutOr404(checkoutId);
    this.assertActive(checkout);
    if (!checkout.seatIds.includes(seatId)) throw notFound('This seat in your checkout');
    const showtime = this.showtimeOr404(checkout.showtimeId);
    this.freeSeats(showtime, checkout, [seatId]);
    checkout.seatIds = checkout.seatIds.filter((id) => id !== seatId);
    // The last seat ends the checkout; the next seat starts a new one and a new timer (docs/04 §6).
    if (checkout.seatIds.length === 0) this.endCheckout(checkout, 'released');
    return this.checkoutView(checkout, locale);
  }

  releaseCheckout(checkoutId: string, locale: Locale): Checkout {
    this.sweep();
    const checkout = this.checkoutOr404(checkoutId);
    if (checkout.status === 'active') this.endCheckout(checkout, 'released');
    return this.checkoutView(checkout, locale);
  }

  /**
   * Moves the guest's checkout to the customer who just signed in (docs/04 §8). The timer doesn't
   * change; the customer's other active checkout is released.
   */
  claimCheckout(checkoutId: string, user: StoredUser, locale: Locale): Checkout {
    this.sweep();
    const checkout = this.checkoutOr404(checkoutId);
    if (checkout.userId !== null && checkout.userId !== user.id) throw notFound('This checkout');
    this.assertActive(checkout);
    if (checkout.userId === null) {
      for (const other of this.checkouts.values()) {
        if (other !== checkout && other.status === 'active' && other.userId === user.id) {
          this.endCheckout(other, 'released');
        }
      }
      checkout.userId = user.id;
    }
    return this.checkoutView(checkout, locale);
  }

  /**
   * Payment step 1 (docs/04 §9): the test card first (P-03), then the checkout in the documented
   * order, then a code by email or SMS as the account says (A-07, BR-18).
   */
  startPayment(
    checkoutId: string,
    user: StoredUser,
    body: StartPaymentBody,
    locale: Locale,
  ): PaymentChallengeAnswer {
    this.sweep();
    // The mock is development only, where PAYMENT_SIMULATE_FAILURES is on.
    const brand = testCardBrand(body.card.number, true);
    if (!brand) {
      throw new MockApiError('TEST_CARD_REQUIRED', 'Only the test cards can be used.');
    }
    const checkout = this.ownCheckout(checkoutId, user);
    this.assertActive(checkout);
    const showtime = this.showtimeOr404(checkout.showtimeId);

    const trouble = this.paymentTrouble;
    this.paymentTrouble = null;
    if (trouble === 'sales-closed') this.closedSales.add(showtime.id);
    if (trouble === 'price-changed') {
      this.priceRise.set(showtime.id, (this.priceRise.get(showtime.id) ?? 0) + 2);
    }

    this.assertSalesOpen(showtime);
    // BR-11: the first booking doesn't need a confirmed email; later ones do.
    if (!user.verified && this.customers.bookings.some((b) => b.userId === user.id)) {
      throw new MockApiError('EMAIL_NOT_VERIFIED', 'Confirm your email address to book again.');
    }
    const totalTnd = this.assertStillHeld(checkout, showtime);
    if (totalTnd !== body.expectedTotalTnd) {
      throw new MockApiError('PRICE_CHANGED', 'Prices changed while you were booking.', {
        totalTnd,
      });
    }
    if (body.card.number === DECLINED_TEST_CARD_NUMBER) {
      throw new MockApiError('PAYMENT_DECLINED', 'The payment was declined.');
    }

    const previous = this.challenges.get(checkout.id);
    if (previous?.status === 'pending') previous.status = 'replaced';
    const now = this.now();
    const challenge: PaymentChallengeState = {
      id: crypto.randomUUID(),
      checkoutId: checkout.id,
      channel: user.paymentCodeChannel === 'sms' && user.phone ? 'sms' : 'email',
      code: newPaymentCode(),
      codeExpiresAt: now + PAYMENT_CODE_MINUTES * 60_000,
      lastSentAt: now,
      sends: 1,
      wrongAttempts: 0,
      status: 'pending',
      brand,
      last4: body.card.number.slice(-4),
      totalTnd,
    };
    this.challenges.set(checkout.id, challenge);
    return this.codeSent(checkout, showtime, challenge, user, locale);
  }

  /** A new code in place of the last one: 30 seconds apart, 3 per card entry (BR-18). */
  resendPaymentCode(
    checkoutId: string,
    user: StoredUser,
    channel: 'email' | undefined,
    locale: Locale,
  ): PaymentChallengeAnswer {
    this.sweep();
    const checkout = this.ownCheckout(checkoutId, user);
    this.assertActive(checkout);
    const challenge = this.pendingChallenge(checkout);
    const now = this.now();
    const wait = Math.ceil(
      (challenge.lastSentAt + PAYMENT_CODE_RESEND_SECONDS * 1000 - now) / 1000,
    );
    if (wait > 0) {
      throw new MockApiError('PAYMENT_CODE_TOO_SOON', 'Wait a moment before asking again.', {
        retryAfterSeconds: wait,
      });
    }
    if (challenge.sends >= PAYMENT_CODES_PER_CARD) {
      throw new MockApiError('PAYMENT_CODE_LIMIT', 'Enter your card again to get a new code.');
    }
    Object.assign(challenge, {
      code: newPaymentCode(),
      codeExpiresAt: now + PAYMENT_CODE_MINUTES * 60_000,
      lastSentAt: now,
      sends: challenge.sends + 1,
      channel: channel ?? challenge.channel,
    });
    const showtime = this.showtimeOr404(checkout.showtimeId);
    return this.codeSent(checkout, showtime, challenge, user, locale);
  }

  /**
   * Payment step 2 (docs/04 §9): the code, then the step 1 checks again; creates the booking. A
   * repeated idempotency key answers the same booking (P-04).
   */
  confirmPayment(
    checkoutId: string,
    user: StoredUser,
    code: string,
    idempotencyKey: string,
    locale: Locale,
  ): Booking {
    this.sweep();
    const repeat = this.customers.bookings.find(
      (b) => b.userId === user.id && b.idempotencyKey === idempotencyKey,
    );
    if (repeat) return this.bookingView(repeat, locale);
    const checkout = this.ownCheckout(checkoutId, user);
    if (checkout.status === 'paid') {
      const booking = this.customers.bookings.find((b) => b.checkoutId === checkout.id);
      if (booking) return this.bookingView(booking, locale);
    }
    this.assertActive(checkout);
    const challenge = this.pendingChallenge(checkout);
    if (challenge.codeExpiresAt <= this.now()) {
      throw new MockApiError('PAYMENT_CODE_EXPIRED', 'This code has expired. Ask for a new one.');
    }
    if (code !== challenge.code) {
      challenge.wrongAttempts += 1;
      const attemptsLeft = PAYMENT_CODE_ATTEMPTS - challenge.wrongAttempts;
      if (attemptsLeft <= 0) {
        challenge.status = 'locked';
        throw new MockApiError('PAYMENT_CODE_LOCKED', 'Enter your card again to get a new code.');
      }
      throw new MockApiError('PAYMENT_CODE_WRONG', 'That code is not right.', { attemptsLeft });
    }

    const showtime = this.showtimeOr404(checkout.showtimeId);
    this.assertSalesOpen(showtime);
    const totalTnd = this.assertStillHeld(checkout, showtime);
    if (totalTnd !== challenge.totalTnd) {
      throw new MockApiError('PRICE_CHANGED', 'Prices changed while you were booking.', {
        totalTnd,
      });
    }
    const seats = this.seatsOf(checkout).sort(bySeatOrder);
    const priced = seats.map((seat) => ({
      id: seat.id,
      row: seat.row,
      number: seat.number,
      type: seat.type,
      capacity: seat.capacity,
      priceTnd: this.priceOf(showtime, seat.type),
    }));
    const booking: StoredBooking = {
      id: crypto.randomUUID(),
      userId: user.id,
      reference: newReference((ref) => this.customers.bookings.some((b) => b.reference === ref)),
      ticketCode: newTicketCode(),
      createdAt: new Date(this.now()).toISOString(),
      showtimeId: showtime.id,
      film: showtime.film.demo.slug,
      cinema: showtime.cinema.demo.slug,
      screen: showtime.screen.name,
      format: showtime.format,
      startsAt: showtime.startsAt,
      endsAt: showtime.endsAt,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
      seats: priced,
      totalTnd,
      status: 'confirmed',
      checkedInAt: null,
      cancelledAt: null,
      cancelReason: null,
      refundTnd: null,
      feedback: null,
      idempotencyKey,
      checkoutId: checkout.id,
      card: { brand: challenge.brand, last4: challenge.last4 },
    };
    this.customers.bookings.push(booking);
    this.saveCustomers();
    checkout.status = 'paid';
    this.setStates(showtime, seats, { status: 'booked' });
    this.accounts.sendEmail(user, 'ticket', `/${locale}/bookings/${booking.id}`);
    challenge.status = 'confirmed';
    return this.bookingView(booking, locale);
  }

  /* ---------- Bookings (docs/04 §10) ---------- */

  /** Upcoming bookings first, soonest first; then the rest, newest first. */
  bookings(user: StoredUser, locale: Locale): Booking[] {
    const views = this.bookingsOf(user).map((b) => this.bookingView(b, locale));
    const upcoming = views
      .filter((b) => b.upcoming)
      .sort((a, b) => a.showtime.startsAt.localeCompare(b.showtime.startsAt));
    const rest = views
      .filter((b) => !b.upcoming)
      .sort((a, b) => b.showtime.startsAt.localeCompare(a.showtime.startsAt));
    return [...upcoming, ...rest];
  }

  booking(id: string, user: StoredUser, locale: Locale): Booking {
    return this.bookingView(this.bookingOr404(id, user), locale);
  }

  cancelBooking(id: string, user: StoredUser, locale: Locale): Booking {
    const booking = this.bookingOr404(id, user);
    const cutoff = Date.parse(booking.startsAt) - CANCELLATION_CUTOFF_HOURS * HOUR;
    if (booking.status !== 'confirmed' || booking.checkedInAt || this.now() > cutoff) {
      throw new MockApiError(
        'CANCELLATION_CLOSED',
        'Bookings can be cancelled until 3 hours before the start.',
      );
    }
    booking.status = 'cancelled';
    booking.cancelledAt = new Date(this.now()).toISOString();
    booking.cancelReason = 'customer';
    booking.refundTnd = booking.totalTnd;
    this.saveCustomers();
    const showtime = this.catalogue.showtimeById.get(booking.showtimeId);
    if (showtime) {
      const seats = booking.seats.flatMap((seat) => showtime.screen.seatsById.get(seat.id) ?? []);
      this.setStates(showtime, seats, { status: 'available' });
    }
    this.accounts.sendEmail(user, 'cancellation', `/${locale}/bookings/${booking.id}`);
    return this.bookingView(booking, locale);
  }

  calendar(id: string, user: StoredUser): string {
    const booking = this.bookingOr404(id, user);
    const film = this.catalogue.filmBySlug.get(booking.film);
    const cinema = this.catalogue.cinemaBySlug.get(booking.cinema);
    return bookingCalendar({
      id: booking.id,
      reference: booking.reference,
      title: film?.demo.originalTitle ?? booking.film,
      format: booking.format,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      place: cinema ? `${cinema.demo.name}, ${cinema.demo.address}` : booking.cinema,
      screen: booking.screen,
      seats: booking.seats.map((seat) => `${seat.row}${String(seat.number)}`),
      now: this.now(),
    });
  }

  /* ---------- Account (docs/02 §5.4) ---------- */

  async register(body: RegisterBody): Promise<{ accessToken: string; user: Me }> {
    const { accessToken, user } = await this.accounts.register({ ...body, theme: 'dark' });
    return { accessToken, user: this.accounts.me(user) };
  }

  async signIn(email: string, password: string): Promise<{ accessToken: string; user: Me }> {
    await this.ready;
    const { accessToken, user } = await this.accounts.signIn(email, password);
    return { accessToken, user: this.accounts.me(user) };
  }

  refreshSession(): { accessToken: string; user: Me } {
    const { accessToken, user } = this.accounts.refresh();
    return { accessToken, user: this.accounts.me(user) };
  }

  /** Payment codes by SMS need a mobile number (A-07). */
  updateMe(user: StoredUser, changes: UpdateMeBody): Me {
    return this.accounts.me(this.accounts.update(user, changes));
  }

  setFavouriteGenres(user: StoredUser, genres: string[]): Me {
    const known = new Set(this.catalogue.genres.map((g) => g.slug));
    const unknown = genres.find((slug) => !known.has(slug));
    if (unknown) throw notFound(`The genre ${unknown}`);
    return this.accounts.me(this.accounts.setGenres(user, genres));
  }

  /** Refused while an upcoming booking exists (docs/01 A-06); the account is anonymized. */
  async deleteAccount(user: StoredUser, password: string): Promise<void> {
    await this.accounts.assertPassword(user, password);
    if (this.bookingsOf(user).some((b) => this.isUpcoming(b))) {
      throw new MockApiError(
        'ACCOUNT_HAS_UPCOMING_BOOKINGS',
        'Cancel your upcoming bookings before deleting your account.',
      );
    }
    this.customers.watchlist = this.customers.watchlist.filter((w) => w.userId !== user.id);
    this.accounts.anonymize(user);
  }

  /** Mailpit's place in development: the emails the mock "sent". */
  outbox(): readonly MockEmail[] {
    return this.accounts.outbox;
  }

  /* ---------- Ratings, watchlist and feedback (docs/01 BR-12, BR-13) ---------- */

  myFilms(user: StoredUser): MyFilms {
    const id = (slug: string) => this.catalogue.filmBySlug.get(slug)?.id;
    return {
      watchlist: this.watchItemsOf(user).flatMap((w) => id(w.film) ?? []),
      ratings: this.ratingsOf(user).flatMap((r) => {
        const filmId = id(r.film);
        return filmId ? [{ filmId, stars: r.stars, review: r.review }] : [];
      }),
      watched: [...new Set(this.watchedOf(user).flatMap((b) => id(b.film) ?? []))],
    };
  }

  rateFilm(user: StoredUser, filmId: string, body: RateBody): MyRating {
    const film = this.filmByIdOr404(filmId);
    if (!this.watchedOf(user).some((b) => b.film === film.demo.slug)) {
      throw new MockApiError('FORBIDDEN', 'You can rate a film after watching it.');
    }
    const existing = this.ratingsOf(user).find((r) => r.film === film.demo.slug);
    if (existing) {
      existing.stars = body.stars;
      existing.review = body.review;
    } else {
      this.customers.ratings.push({
        userId: user.id,
        film: film.demo.slug,
        stars: body.stars,
        review: body.review,
      });
    }
    this.saveCustomers();
    return { filmId: film.id, stars: body.stars, review: body.review };
  }

  removeRating(user: StoredUser, filmId: string): void {
    const film = this.filmByIdOr404(filmId);
    this.customers.ratings = this.customers.ratings.filter(
      (r) => !(r.userId === user.id && r.film === film.demo.slug),
    );
    this.saveCustomers();
  }

  /** Newest first, with each film's next showtime. */
  watchlist(user: StoredUser, locale: Locale): WatchlistItem[] {
    return this.watchItemsOf(user)
      .flatMap((item) => {
        const film = this.catalogue.filmBySlug.get(item.film);
        if (!film) return [];
        const next = this.upcoming().find((s) => s.film === film);
        return [
          {
            film: this.filmSummary(film, locale),
            addedAt: item.addedAt,
            nextShowtime: next
              ? {
                  id: next.id,
                  startsAt: next.startsAt,
                  cinema: this.cinemaRef(next.cinema, locale),
                }
              : null,
          },
        ];
      })
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }

  addToWatchlist(user: StoredUser, filmId: string): void {
    const film = this.filmByIdOr404(filmId);
    if (this.watchItemsOf(user).some((w) => w.film === film.demo.slug)) return;
    this.customers.watchlist.push({
      userId: user.id,
      film: film.demo.slug,
      addedAt: new Date(this.now()).toISOString(),
    });
    this.saveCustomers();
  }

  removeFromWatchlist(user: StoredUser, filmId: string): void {
    const film = this.filmByIdOr404(filmId);
    this.customers.watchlist = this.customers.watchlist.filter(
      (w) => !(w.userId === user.id && w.film === film.demo.slug),
    );
    this.saveCustomers();
  }

  /** One per booking, after the show and within 7 days (BR-13). */
  sendFeedback(bookingId: string, user: StoredUser, body: FeedbackBody) {
    const booking = this.bookingOr404(bookingId, user);
    if (booking.status !== 'confirmed' || Date.parse(booking.endsAt) > this.now()) {
      throw new MockApiError('FORBIDDEN', 'Feedback opens when the showtime ends.');
    }
    const until = Date.parse(booking.endsAt) + FEEDBACK_WINDOW_DAYS * DAY;
    if (booking.feedback || this.now() > until) {
      throw new MockApiError('FEEDBACK_CLOSED', 'Feedback for this booking is closed.');
    }
    booking.feedback = { ...body, createdAt: new Date(this.now()).toISOString() };
    this.saveCustomers();
    return booking.feedback;
  }

  /* ---------- Assistant (docs/05 Part B) ---------- */

  assistantStatus(viewer: Viewer = null): AssistantStatus {
    const limit = viewer ? AI_CUSTOMER_DAILY_LIMIT : AI_GUEST_DAILY_LIMIT;
    return {
      enabled: this.settings.assistant,
      dailyLimit: limit,
      remaining: Math.max(0, limit - this.assistantUsedToday(viewer)),
    };
  }

  chat(body: ChatBody, viewer: Viewer = null): AssistantReply {
    if (!this.settings.assistant) throw notFound('The assistant');
    const limit = viewer ? AI_CUSTOMER_DAILY_LIMIT : AI_GUEST_DAILY_LIMIT;
    const used = this.assistantUsedToday(viewer);
    if (used >= limit) {
      throw new MockApiError('ASSISTANT_LIMIT_REACHED', 'You have used today’s messages.');
    }
    this.storage.setItem(
      this.assistantUsageKey(viewer),
      JSON.stringify({ date: tunisToday(new Date(this.now())), used: used + 1 }),
    );
    const reply = scriptedReply(body.messages, {
      locale: body.locale,
      today: tunisToday(new Date(this.now())),
      upcoming: this.upcoming(),
      films: this.publishedFilms(),
      almostFull: (s) => this.almostFull(s),
      showtimeCard: (s) => this.assistantShowtime(s, body.locale),
      filmCard: (film) => this.filmSummary(film, body.locale),
      bestSeats: (s, partySize) => this.bestSeats(s, partySize),
      myBookings: viewer
        ? () =>
            this.bookingsOf(viewer)
              .filter((b) => this.isUpcoming(b))
              .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
              .map((b) => this.assistantBooking(b, body.locale))
        : null,
      recommendations: () =>
        this.recommendations({ limit: 3 }, body.locale, viewer).items.map((item) => ({
          film: item.film,
          reason: item.reason,
        })),
    });
    return { ...reply, remaining: limit - used - 1 };
  }

  /* ---------- Time passing ---------- */

  /**
   * Runs once a second in the browser: expires holds (the sweeper of docs/04 §7) and moves the
   * simulated visitors on the seat maps someone is watching.
   */
  tick(): void {
    this.sweep();
    if (this.settings.visitors) this.moveVisitors();
  }

  /** Development control: the next seat the visitor asks for is taken a moment earlier (S-08). */
  armLostRace(): void {
    this.loseNextSeat = true;
  }

  /** Development control: the next payment finds the prices changed or the sales closed. */
  armPaymentTrouble(trouble: PaymentTrouble | null): void {
    this.paymentTrouble = trouble;
  }

  /* ---------- Payment helpers ---------- */

  private ownCheckout(checkoutId: string, user: StoredUser): VisitorCheckout {
    const checkout = this.checkoutOr404(checkoutId);
    if (checkout.userId !== user.id) throw notFound('This checkout');
    return checkout;
  }

  /** Every seat still held by this checkout; answers the current total. */
  private assertStillHeld(checkout: VisitorCheckout, showtime: MockShowtime): number {
    const states = this.inventory.of(showtime, this.now());
    const seats = this.seatsOf(checkout);
    const allHeld =
      seats.length > 0 &&
      seats.every((seat) => {
        const state = effectiveState(states.get(seat.id), this.now());
        return state.status === 'held' && state.holder === checkout.id;
      });
    if (!allHeld) throw new MockApiError('HOLD_EXPIRED', 'This hold has ended.');
    return seats.reduce((sum, seat) => sum + this.priceOf(showtime, seat.type), 0);
  }

  /** No code waiting (3 wrong tries, or never sent): the card is entered again. */
  private pendingChallenge(checkout: VisitorCheckout): PaymentChallengeState {
    const challenge = this.challenges.get(checkout.id);
    if (challenge?.status !== 'pending') {
      throw new MockApiError('PAYMENT_CODE_LOCKED', 'Enter your card again to get a new code.');
    }
    return challenge;
  }

  /**
   * Sends the challenge's code and answers it. Less than 2 minutes left on the hold: it lasts 2
   * minutes from now, once per checkout (BR-18). Seats don't change, so nothing is broadcast.
   */
  private codeSent(
    checkout: VisitorCheckout,
    showtime: MockShowtime,
    challenge: PaymentChallengeState,
    user: StoredUser,
    locale: Locale,
  ): PaymentChallengeAnswer {
    const now = this.now();
    const extendTo = now + PAYMENT_HOLD_EXTENSION_SECONDS * 1000;
    const holdExtended = !checkout.extended && checkout.expiresAt < extendTo;
    if (holdExtended) {
      checkout.extended = true;
      checkout.expiresAt = extendTo;
      const states = this.inventory.of(showtime, now);
      for (const seatId of checkout.seatIds) {
        const state = states.get(seatId);
        if (state?.status === 'held' && state.holder === checkout.id) {
          states.set(seatId, { ...state, expiresAt: extendTo });
        }
      }
    }
    this.accounts.sendPaymentCode(user, challenge.channel, challenge.code);
    return {
      challenge: {
        id: challenge.id,
        channel: challenge.channel,
        sentTo:
          challenge.channel === 'sms' && user.phone ? maskPhone(user.phone) : maskEmail(user.email),
        codeExpiresAt: new Date(challenge.codeExpiresAt).toISOString(),
        resendAt: new Date(challenge.lastSentAt + PAYMENT_CODE_RESEND_SECONDS * 1000).toISOString(),
        codesLeft: PAYMENT_CODES_PER_CARD - challenge.sends,
        card: { brand: challenge.brand, last4: challenge.last4 },
        totalTnd: challenge.totalTnd,
      },
      checkout: this.checkoutView(checkout, locale),
      holdExtended,
    };
  }

  /* ---------- Views ---------- */

  private cinemaRef(cinema: MockCinema, locale: Locale): CinemaRef {
    return {
      id: cinema.id,
      slug: cinema.demo.slug,
      name: cinema.demo.name,
      city: { slug: cinema.city.slug, name: pickLocalized(cinema.city.name, locale) },
    };
  }

  private cinemaView(cinema: MockCinema, locale: Locale): Cinema {
    const { demo } = cinema;
    return {
      ...this.cinemaRef(cinema, locale),
      address: demo.address,
      phone: demo.phone,
      latitude: demo.latitude,
      longitude: demo.longitude,
      formats: cinema.formats,
      screens: cinema.screens.map((screen) => ({
        id: screen.id,
        name: screen.name,
        formats: [...screen.formats],
        capacity: screen.layout.capacity,
      })),
    };
  }

  private filmStatus(film: MockFilm): FilmStatus {
    if (film.releaseDate > this.catalogue.today) return 'coming_soon';
    return this.upcoming().some((s) => s.film === film) ? 'now_showing' : 'not_showing';
  }

  private filmSummary(film: MockFilm, locale: Locale): FilmSummary {
    const { demo } = film;
    const formats = new Set(
      this.upcoming()
        .filter((s) => s.film === film)
        .map((s) => s.format),
    );
    return {
      id: film.id,
      slug: demo.slug,
      title: filmTitle(film, locale),
      originalTitle: demo.originalTitle,
      year: demo.year,
      releaseDate: film.releaseDate,
      runtimeMinutes: demo.runtimeMinutes,
      ageRating: demo.ageRating,
      genres: film.genres.map((g) => ({ slug: g.slug, name: pickLocalized(g.name, locale) })),
      posterUrl: filmPosterUrl(film),
      status: this.filmStatus(film),
      formats: FORMAT_ORDER.filter((format) => formats.has(format)),
      rating:
        demo.demoRating.count > 0
          ? { average: demo.demoRating.average, count: demo.demoRating.count }
          : null,
    };
  }

  private priceOf(showtime: MockShowtime, seatType: MockSeat['type']): number {
    const price = showtime.cinema.prices.find(
      (p) => p.format === showtime.format && p.seatType === seatType,
    );
    if (!price)
      throw new Error(
        `No ${seatType} price for ${showtime.format} at ${showtime.cinema.demo.slug}`,
      );
    return price.priceTnd + (this.priceRise.get(showtime.id) ?? 0);
  }

  private almostFull(showtime: MockShowtime): boolean {
    const free = this.inventory.freeCapacity(showtime, this.now());
    return free < showtime.screen.layout.capacity * ALMOST_FULL_SHARE;
  }

  private showtimeView(showtime: MockShowtime): Showtime {
    return {
      id: showtime.id,
      startsAt: showtime.startsAt,
      endsAt: showtime.endsAt,
      format: showtime.format,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
      screen: { id: showtime.screen.id, name: showtime.screen.name },
      fromPriceTnd: this.priceOf(showtime, 'standard'),
      almostFull: this.almostFull(showtime),
    };
  }

  private showtimeDetail(showtime: MockShowtime, locale: Locale): ShowtimeDetail {
    const seatTypes = new Set(showtime.screen.seats.map((seat) => seat.type));
    return {
      ...this.showtimeView(showtime),
      status: showtime.status,
      salesOpen: this.salesOpen(showtime),
      film: this.filmSummary(showtime.film, locale),
      cinema: this.cinemaRef(showtime.cinema, locale),
      prices: (['standard', 'couple'] as const)
        .filter((type) => seatTypes.has(type))
        .map((seatType) => ({ seatType, priceTnd: this.priceOf(showtime, seatType) })),
    };
  }

  private assistantShowtime(showtime: MockShowtime, locale: Locale): AssistantShowtime {
    return {
      id: showtime.id,
      startsAt: showtime.startsAt,
      format: showtime.format,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
      fromPriceTnd: this.priceOf(showtime, 'standard'),
      film: {
        slug: showtime.film.demo.slug,
        title: filmTitle(showtime.film, locale),
        posterUrl: filmPosterUrl(showtime.film),
      },
      cinema: this.cinemaRef(showtime.cinema, locale),
    };
  }

  private checkoutView(checkout: VisitorCheckout, locale: Locale): Checkout {
    const showtime = this.showtimeOr404(checkout.showtimeId);
    const seats = this.seatsOf(checkout)
      .sort(bySeatOrder)
      .map((seat) => ({
        id: seat.id,
        row: seat.row,
        number: seat.number,
        type: seat.type,
        capacity: seat.capacity,
        priceTnd: this.priceOf(showtime, seat.type),
      }));
    return {
      id: checkout.id,
      status: checkout.status,
      expiresAt: new Date(checkout.expiresAt).toISOString(),
      serverNow: new Date(this.now()).toISOString(),
      showtime: this.showtimeDetail(showtime, locale),
      seats,
      peopleCount: peopleCount(seats),
      totalTnd: seats.reduce((sum, seat) => sum + seat.priceTnd, 0),
      // The mock is development only, where PAYMENT_SIMULATE_FAILURES is on.
      canSimulateDecline: true,
    };
  }

  private bookingView(booking: StoredBooking, locale: Locale): Booking {
    const film = this.catalogue.filmBySlug.get(booking.film);
    const cinema = this.catalogue.cinemaBySlug.get(booking.cinema);
    if (!film || !cinema) throw notFound('This booking');
    const live = this.catalogue.showtimeById.get(booking.showtimeId);
    const now = this.now();
    const startsAt = Date.parse(booking.startsAt);
    const endsAt = Date.parse(booking.endsAt);
    const cancelUntil = startsAt - CANCELLATION_CUTOFF_HOURS * HOUR;
    const feedbackUntil = endsAt + FEEDBACK_WINDOW_DAYS * DAY;
    const confirmed = booking.status === 'confirmed';
    const screenId =
      cinema.screens.find((s) => s.name === booking.screen)?.id ??
      deterministicUuid(`screen|${booking.cinema}|${booking.screen}`);
    const standard = cinema.prices.find(
      (p) => p.format === booking.format && p.seatType === 'standard',
    );
    return {
      id: booking.id,
      reference: booking.reference,
      ticketCode: booking.ticketCode,
      status: booking.status,
      createdAt: booking.createdAt,
      showtime: {
        id: booking.showtimeId,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
        format: booking.format,
        audioLanguage: booking.audioLanguage,
        subtitleLanguage: booking.subtitleLanguage,
        version: booking.version,
        screen: { id: screenId, name: booking.screen },
        fromPriceTnd: standard?.priceTnd ?? 0,
        almostFull: live ? this.almostFull(live) : false,
        film: this.filmSummary(film, locale),
        cinema: this.cinemaRef(cinema, locale),
      },
      seats: booking.seats.map((seat) => ({ ...seat })),
      peopleCount: peopleCount(booking.seats),
      totalTnd: booking.totalTnd,
      checkedInAt: booking.checkedInAt,
      cancelledAt: booking.cancelledAt,
      cancelReason: booking.cancelReason,
      refundTnd: booking.refundTnd,
      upcoming: confirmed && endsAt > now,
      cancelUntil: new Date(cancelUntil).toISOString(),
      canCancel: confirmed && !booking.checkedInAt && now <= cancelUntil,
      feedbackUntil: new Date(feedbackUntil).toISOString(),
      feedbackOpen: confirmed && endsAt <= now && now <= feedbackUntil && !booking.feedback,
      feedback: booking.feedback
        ? { ...booking.feedback, reasons: [...booking.feedback.reasons] }
        : null,
    };
  }

  private assistantBooking(booking: StoredBooking, locale: Locale): AssistantBooking {
    const film = this.catalogue.filmBySlug.get(booking.film);
    const cinema = this.catalogue.cinemaBySlug.get(booking.cinema);
    if (!film || !cinema) throw notFound('This booking');
    return {
      id: booking.id,
      reference: booking.reference,
      startsAt: booking.startsAt,
      film: {
        slug: film.demo.slug,
        title: filmTitle(film, locale),
        posterUrl: filmPosterUrl(film),
      },
      cinema: this.cinemaRef(cinema, locale),
      screen: booking.screen,
      seats: booking.seats.map((seat) => `${seat.row}${String(seat.number)}`),
    };
  }

  /* ---------- Rules ---------- */

  /**
   * Scheduled showtimes that haven't started, in start order: what customers see. Cancelled
   * showtimes, unpublished films and inactive cinemas are left out.
   */
  private upcoming(): MockShowtime[] {
    const now = this.now();
    return this.catalogue.showtimes.filter(
      (s) =>
        s.startsAtMs > now && s.status === 'scheduled' && s.film.isPublished && s.cinema.isActive,
    );
  }

  /** Films customers can see. */
  private publishedFilms(): MockFilm[] {
    return this.catalogue.films.filter((film) => film.isPublished);
  }

  private salesOpen(showtime: MockShowtime): boolean {
    return (
      showtime.status === 'scheduled' &&
      !this.closedSales.has(showtime.id) &&
      showtime.startsAtMs > this.now()
    );
  }

  /**
   * A cancelled showtime: the checkouts holding its seats are released, and so are the holds of
   * the simulated other visitors (docs/04 §10).
   */
  private releaseCheckouts(showtime: MockShowtime): void {
    for (const checkout of this.checkouts.values()) {
      if (checkout.showtimeId !== showtime.id || checkout.status !== 'active') continue;
      this.endCheckout(checkout, 'released');
      this.hub.publishCheckoutExpired({ checkoutId: checkout.id });
    }
    const now = this.now();
    const states = this.inventory.of(showtime, now);
    const held = showtime.screen.seats.filter(
      (seat) => effectiveState(states.get(seat.id), now).status === 'held',
    );
    if (held.length) this.setStates(showtime, held, { status: 'available' });
  }

  /** Confirmed and the showtime hasn't ended. */
  private isUpcoming(booking: StoredBooking): boolean {
    return booking.status === 'confirmed' && Date.parse(booking.endsAt) > this.now();
  }

  private popularity(film: MockFilm): number {
    const daysOut = -film.demo.releaseOffsetDays;
    const freshness = daysOut <= 14 ? 1.6 : daysOut <= 35 ? 1.2 : 1;
    return Math.log10(film.demo.demoRating.count + 10) * freshness * film.demo.demoRating.average;
  }

  /** 1 for the most popular film now showing down towards 0; 0 when not showing. */
  private popularityRank(): (film: MockFilm) => number {
    const showing = this.publishedFilms()
      .filter((film) => this.filmStatus(film) === 'now_showing')
      .sort((a, b) => this.popularity(b) - this.popularity(a));
    return (film) => {
      const index = showing.indexOf(film);
      return index < 0 ? 0 : 1 - index / showing.length;
    };
  }

  /** Films now showing, or coming within 30 days (docs/05 §A2). */
  private recommendable(): MockFilm[] {
    const until = new Date(Date.parse(`${this.catalogue.today}T12:00:00Z`) + SOON_DAYS * DAY)
      .toISOString()
      .slice(0, 10);
    return this.publishedFilms().filter((film) => {
      const status = this.filmStatus(film);
      return status === 'now_showing' || (status === 'coming_soon' && film.releaseDate <= until);
    });
  }

  private tasteOf(user: StoredUser): Taste {
    const film = (slug: string) => this.catalogue.filmBySlug.get(slug);
    const watched = [...new Set(this.watchedOf(user).map((b) => b.film))].flatMap(
      (slug) => film(slug) ?? [],
    );
    const booked = new Set(
      this.bookingsOf(user)
        .filter((b) => this.isUpcoming(b))
        .flatMap((b) => film(b.film) ?? []),
    );
    const ratings = new Map<MockFilm, number>();
    for (const rating of this.ratingsOf(user)) {
      const rated = film(rating.film);
      if (rated) ratings.set(rated, rating.stars);
    }
    return {
      watched,
      booked,
      ratings,
      watchlist: this.watchItemsOf(user).flatMap((w) => film(w.film) ?? []),
      genres: user.genres,
    };
  }

  private genreName(slug: string, locale: Locale): string {
    const genre = this.catalogue.genres.find((g) => g.slug === slug);
    return genre ? pickLocalized(genre.name, locale) : slug;
  }

  private assertSalesOpen(showtime: MockShowtime): void {
    if (!this.salesOpen(showtime)) {
      throw new MockApiError('SALES_CLOSED', 'Ticket sales for this showtime are closed.');
    }
  }

  private assertActive(checkout: VisitorCheckout): void {
    if (checkout.status !== 'active') {
      throw new MockApiError('HOLD_EXPIRED', 'This hold has ended.');
    }
  }

  private assertWithinLimit(seats: MockSeat[]): void {
    if (peopleCount(seats) > MAX_PEOPLE_PER_BOOKING) {
      throw new MockApiError('SEAT_LIMIT_REACHED', 'A booking is limited to 10 people.', {
        maxPeople: MAX_PEOPLE_PER_BOOKING,
      });
    }
  }

  /** Every seat must be free, held with an expired hold, or held by `ownCheckoutId` (docs/04 §5). */
  private assertAvailable(showtime: MockShowtime, seats: MockSeat[], ownCheckoutId?: string): void {
    const now = this.now();
    const states = this.inventory.of(showtime, now);
    const free = (seat: MockSeat) => {
      const state = effectiveState(states.get(seat.id), now);
      return (
        state.status === 'available' || (state.status === 'held' && state.holder === ownCheckoutId)
      );
    };
    if (this.loseNextSeat) {
      const lost = seats.find(free);
      if (lost) {
        this.loseNextSeat = false;
        this.setStates(showtime, [lost], {
          status: 'held',
          holder: OTHER_VISITOR,
          expiresAt: now + 90_000,
        });
      }
    }
    const taken = seats.filter((seat) => !free(seat));
    if (taken.length) {
      throw new MockApiError('SEAT_UNAVAILABLE', 'One or more seats are no longer available.', {
        seatIds: taken.map((seat) => seat.id),
      });
    }
  }

  private hold(checkout: VisitorCheckout, showtime: MockShowtime, seats: MockSeat[]): void {
    if (!seats.length) return;
    this.setStates(showtime, seats, {
      status: 'held',
      holder: checkout.id,
      expiresAt: checkout.expiresAt,
    });
    checkout.seatIds.push(...seats.map((seat) => seat.id));
  }

  /** Frees the seats this checkout still holds; a seat someone took after expiry stays theirs. */
  private freeSeats(showtime: MockShowtime, checkout: VisitorCheckout, seatIds: string[]): void {
    const states = this.inventory.of(showtime, this.now());
    const mine = seatIds
      .filter((id) => {
        const state = states.get(id);
        return state?.status === 'held' && state.holder === checkout.id;
      })
      .flatMap((id) => showtime.screen.seatsById.get(id) ?? []);
    this.setStates(showtime, mine, { status: 'available' });
  }

  private endCheckout(checkout: VisitorCheckout, status: 'released' | 'expired'): void {
    const showtime = this.catalogue.showtimeById.get(checkout.showtimeId);
    if (showtime) this.freeSeats(showtime, checkout, checkout.seatIds);
    checkout.seatIds = [];
    checkout.status = status;
  }

  /** Changes seats, then broadcasts the change, as the API does after commit. */
  private setStates(showtime: MockShowtime, seats: MockSeat[], state: SeatState): void {
    if (!seats.length) return;
    const states = this.inventory.of(showtime, this.now());
    for (const seat of seats) {
      if (state.status === 'available') states.delete(seat.id);
      else states.set(seat.id, state);
    }
    this.hub.publishSeatsChanged({
      showtimeId: showtime.id,
      changes: seats.map((seat) => ({ seatId: seat.id, status: state.status })),
    });
  }

  /** The sweeper (docs/04 §7): ends expired checkouts and frees expired holds, with their events. */
  private sweep(): void {
    const now = this.now();
    for (const checkout of this.checkouts.values()) {
      if (checkout.status === 'active' && checkout.expiresAt <= now) {
        this.endCheckout(checkout, 'expired');
        this.hub.publishCheckoutExpired({ checkoutId: checkout.id });
      }
    }
    for (const [showtimeId, states] of this.inventory.entries()) {
      const expired = [...states.entries()]
        .filter(([, state]) => state.status === 'held' && state.expiresAt <= now)
        .map(([seatId]) => seatId);
      const showtime = this.catalogue.showtimeById.get(showtimeId);
      if (!expired.length || !showtime) continue;
      this.setStates(
        showtime,
        expired.flatMap((id) => showtime.screen.seatsById.get(id) ?? []),
        { status: 'available' },
      );
    }
  }

  /** Other visitors hold, book and release seats every few seconds on watched seat maps. */
  private moveVisitors(): void {
    const now = this.now();
    for (const showtimeId of this.hub.watchedShowtimes()) {
      const showtime = this.catalogue.showtimeById.get(showtimeId);
      if (!showtime || !this.salesOpen(showtime)) continue;
      const next = this.nextVisitorMove.get(showtimeId);
      if (next === undefined || now < next) {
        // A new room waits a moment before the first move.
        if (next === undefined) this.nextVisitorMove.set(showtimeId, now + 1500);
        continue;
      }
      this.nextVisitorMove.set(showtimeId, now + 2500 + this.random() * 3500);

      const states = this.inventory.of(showtime, now);
      const { seats } = showtime.screen;
      const pick = <T>(list: T[]): T | undefined => list[Math.floor(this.random() * list.length)];
      const roll = this.random();
      const held = seats.filter((seat) => {
        const state = states.get(seat.id);
        return state?.status === 'held' && state.holder === OTHER_VISITOR;
      });
      if (roll < 0.5 || held.length === 0) {
        const seat = pick(
          seats.filter((s) => effectiveState(states.get(s.id), now).status === 'available'),
        );
        if (!seat) continue;
        const expiresAt = now + (40 + Math.floor(this.random() * 80)) * 1000;
        this.setStates(showtime, [seat], { status: 'held', holder: OTHER_VISITOR, expiresAt });
      } else {
        const seat = pick(held);
        if (!seat) continue;
        this.setStates(
          showtime,
          [seat],
          roll < 0.8 ? { status: 'booked' } : { status: 'available' },
        );
      }
    }
  }

  /* ---------- Lookups ---------- */

  /**
   * The visitor's active checkout: a signed-in customer's own, else the guest's, which the customer
   * can claim (docs/04 §8). A guest doesn't see a checkout that belongs to a customer.
   */
  private activeCheckout(viewer: Viewer): VisitorCheckout | undefined {
    const active = [...this.checkouts.values()].filter((c) => c.status === 'active');
    return (
      (viewer ? active.find((c) => c.userId === viewer.id) : undefined) ??
      active.find((c) => c.userId === null)
    );
  }

  private bookingsOf(user: StoredUser): StoredBooking[] {
    return this.customers.bookings.filter((b) => b.userId === user.id);
  }

  /** Confirmed bookings whose showtime has ended: the customer can rate the film (BR-12). */
  private watchedOf(user: StoredUser): StoredBooking[] {
    return this.bookingsOf(user).filter(
      (b) => b.status === 'confirmed' && Date.parse(b.endsAt) <= this.now(),
    );
  }

  private ratingsOf(user: StoredUser) {
    return this.customers.ratings.filter((r) => r.userId === user.id);
  }

  private watchItemsOf(user: StoredUser) {
    return this.customers.watchlist.filter((w) => w.userId === user.id);
  }

  private bookingOr404(id: string, user: StoredUser): StoredBooking {
    const booking = this.customers.bookings.find((b) => b.id === id && b.userId === user.id);
    if (!booking) throw notFound('This booking');
    return booking;
  }

  private filmByIdOr404(id: string): MockFilm {
    const film = this.catalogue.films.find((f) => f.id === id);
    if (!film?.isPublished) throw notFound('This film');
    return film;
  }

  private seatsOf(checkout: VisitorCheckout): MockSeat[] {
    const showtime = this.catalogue.showtimeById.get(checkout.showtimeId);
    return checkout.seatIds.flatMap((id) => showtime?.screen.seatsById.get(id) ?? []);
  }

  private bestSeats(showtime: MockShowtime, partySize: number) {
    const now = this.now();
    const states = this.inventory.of(showtime, now);
    const { layout, seats, seatsById } = showtime.screen;
    const [best] = findBestSeats(
      seats,
      (seat) => effectiveState(states.get(seat.id), now).status === 'available',
      { partySize, rows: layout.rows, columns: layout.columns },
    );
    if (!best) return null;
    const chosen = best.seatIds.flatMap((id) => seatsById.get(id) ?? []);
    return {
      seats: chosen,
      totalTnd: chosen.reduce((sum, seat) => sum + this.priceOf(showtime, seat.type), 0),
    };
  }

  /** Each customer has their own count; the guest's is the browser's. */
  private assistantUsageKey(viewer: Viewer): string {
    return viewer ? `${ASSISTANT_USAGE_KEY}:${viewer.id}` : ASSISTANT_USAGE_KEY;
  }

  private assistantUsedToday(viewer: Viewer = null): number {
    try {
      const saved = JSON.parse(this.storage.getItem(this.assistantUsageKey(viewer)) ?? 'null') as {
        date?: unknown;
        used?: unknown;
      } | null;
      const today = tunisToday(new Date(this.now()));
      return saved?.date === today && typeof saved.used === 'number' ? saved.used : 0;
    } catch {
      return 0;
    }
  }

  private cinemaOr404(slug: string): MockCinema {
    const cinema = this.catalogue.cinemaBySlug.get(slug);
    if (!cinema?.isActive) throw notFound('This cinema');
    return cinema;
  }

  private filmOr404(slug: string): MockFilm {
    const film = this.catalogue.filmBySlug.get(slug);
    if (!film?.isPublished) throw notFound('This film');
    return film;
  }

  /** A showtime customers can open; a cancelled one still answers, with sales closed. */
  private showtimeOr404(id: string): MockShowtime {
    const showtime = this.catalogue.showtimeById.get(id);
    if (!showtime?.film.isPublished || !showtime.cinema.isActive) {
      throw notFound('This showtime');
    }
    return showtime;
  }

  private checkoutOr404(id: string): VisitorCheckout {
    const checkout = this.checkouts.get(id);
    if (!checkout) throw notFound('This checkout');
    return checkout;
  }

  private seatsOr404(showtime: MockShowtime, seatIds: string[]): MockSeat[] {
    return seatIds.map((id) => {
      const seat = showtime.screen.seatsById.get(id);
      if (!seat) throw notFound('This seat');
      return seat;
    });
  }
}
