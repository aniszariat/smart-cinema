/**
 * The mock API's server side: answers the guest endpoints from the demo data and keeps in-memory
 * state that follows docs/04 (holds, the 8-minute timer, the 10-person limit, one checkout per
 * visitor, expiry) and docs/05 (popular films, assistant limits). Every answer has the contract's
 * shape; the handlers check it again before sending.
 *
 * The browser tab is one visitor. State lives in memory, so a reload starts fresh, like a page close
 * that released the seats (docs/04 §6). Only the assistant's daily count is stored.
 */
import { tunisToday } from '@smart-cinema/demo-data';
import {
  AI_GUEST_DAILY_LIMIT,
  ALMOST_FULL_SHARE,
  type AssistantReply,
  type AssistantShowtime,
  type AssistantStatus,
  type Checkout,
  type CheckoutStatus,
  type Cinema,
  type CinemaDetail,
  type CinemaRef,
  type FilmDetail,
  type FilmStatus,
  type FilmSummary,
  findBestSeats,
  type Genre,
  HOLD_MINUTES,
  type Locale,
  MAX_PEOPLE_PER_BOOKING,
  normalizeForSearch,
  peopleCount,
  pickLocalized,
  type Recommendations,
  type SeatMap,
  type Showtime,
  type ShowtimeDetail,
} from '@smart-cinema/shared';
import type {
  assistantChatBodySchema,
  cinemaShowtimesQuerySchema,
  createCheckoutBodySchema,
  filmListQuerySchema,
  filmShowtimesQuerySchema,
  recommendationsQuerySchema,
} from '@smart-cinema/shared';
import type { z } from 'zod';

import { mockRealtimeHub, type MockRealtimeHub } from '../realtime/hub';
import { scriptedReply } from './assistant';
import {
  buildCatalogue,
  FORMAT_ORDER,
  type Catalogue,
  type MockCinema,
  type MockFilm,
  type MockSeat,
  type MockShowtime,
} from './catalogue';
import { MockApiError, notFound } from './errors';
import { effectiveState, OTHER_VISITOR, SeatInventory, type SeatState } from './inventory';

type FilmListQuery = z.output<typeof filmListQuerySchema>;
type FilmShowtimesQuery = z.output<typeof filmShowtimesQuerySchema>;
type CinemaShowtimesQuery = z.output<typeof cinemaShowtimesQuerySchema>;
type RecommendationsQuery = z.output<typeof recommendationsQuerySchema>;
type CreateCheckoutBody = z.output<typeof createCheckoutBodySchema>;
type ChatBody = z.output<typeof assistantChatBodySchema>;

/** Where the mock keeps what must survive a reload (the assistant's daily count). */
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
}

const ASSISTANT_USAGE_KEY = 'sc-mock-assistant-usage';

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
  private readonly inventory = new SeatInventory();
  private readonly checkouts = new Map<string, VisitorCheckout>();
  private activeCheckoutId: string | null = null;
  private loseNextSeat = false;
  private readonly nextVisitorMove = new Map<string, number>();

  constructor(options: MockServerOptions = {}) {
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.storage = options.storage ?? memoryStore();
    this.hub = options.hub ?? mockRealtimeHub;
    this.settings = {
      holdSeconds: options.holdSeconds ?? HOLD_MINUTES * 60,
      visitors: options.visitors ?? true,
      assistant: options.assistant ?? true,
    };
    this.catalogue = buildCatalogue(tunisToday(new Date(this.now())));
  }

  /* ---------- Catalogue ---------- */

  cinemas(locale: Locale): Cinema[] {
    return this.catalogue.cinemas.map((cinema) => this.cinemaView(cinema, locale));
  }

  cinema(slug: string, locale: Locale): CinemaDetail {
    const cinema = this.cinemaOr404(slug);
    const prices = [...cinema.demo.prices].sort(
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
          [film.demo.originalTitle, ...film.demo.directors, ...film.demo.cast].join(' '),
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
    return this.catalogue.films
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
    return {
      ...this.filmSummary(film, locale),
      tagline: null,
      synopsis: pickLocalized(film.demo.synopsis, locale),
      originalLanguage: film.demo.originalLanguage,
      backdropUrl: `/media/backdrops/${film.demo.slug}.svg`,
      trailerUrl: null,
      directors: film.demo.directors.map(person),
      producers: [],
      cast: film.demo.cast.map((name) => ({ ...person(name), character: null })),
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

  seatMap(id: string): SeatMap {
    this.sweep();
    const showtime = this.showtimeOr404(id);
    const now = this.now();
    const states = this.inventory.of(showtime, now);
    const active = this.activeCheckout();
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

  /** Popular films (docs/05 §A5): tickets of the last 14 days, here a stable score from the demo data. */
  recommendations(query: RecommendationsQuery, locale: Locale): Recommendations {
    const cinema =
      query.cinema === undefined ? undefined : this.catalogue.cinemaBySlug.get(query.cinema);
    const upcoming = this.upcoming();
    const showing = this.catalogue.films.filter((film) =>
      upcoming.some((s) => s.film === film && (cinema === undefined || s.cinema === cinema)),
    );
    const popularity = (film: MockFilm) => {
      const daysOut = -film.demo.releaseOffsetDays;
      const freshness = daysOut <= 14 ? 1.6 : daysOut <= 35 ? 1.2 : 1;
      return Math.log10(film.demo.demoRating.count + 10) * freshness * film.demo.demoRating.average;
    };
    const items = showing
      .sort((a, b) => popularity(b) - popularity(a) || a.demo.slug.localeCompare(b.demo.slug))
      .slice(0, query.limit)
      .map((film) => ({
        film: this.filmSummary(film, locale),
        reason: { kind: 'popular' as const, cinema: cinema ? cinema.demo.name : null },
      }));
    return { personal: false, items };
  }

  /* ---------- Checkouts (docs/04) ---------- */

  currentCheckout(locale: Locale): Checkout | null {
    this.sweep();
    const active = this.activeCheckout();
    return active ? this.checkoutView(active, locale) : null;
  }

  createCheckout(body: CreateCheckoutBody, locale: Locale): Checkout {
    this.sweep();
    const showtime = this.showtimeOr404(body.showtimeId);
    this.assertSalesOpen(showtime);
    const seats = this.seatsOr404(showtime, body.seatIds);
    const existing = this.activeCheckout();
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
    };
    this.checkouts.set(checkout.id, checkout);
    this.activeCheckoutId = checkout.id;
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

  /* ---------- Assistant (docs/05 Part B) ---------- */

  assistantStatus(): AssistantStatus {
    return {
      enabled: this.settings.assistant,
      dailyLimit: AI_GUEST_DAILY_LIMIT,
      remaining: Math.max(0, AI_GUEST_DAILY_LIMIT - this.assistantUsedToday()),
    };
  }

  chat(body: ChatBody): AssistantReply {
    if (!this.settings.assistant) throw notFound('The assistant');
    const used = this.assistantUsedToday();
    if (used >= AI_GUEST_DAILY_LIMIT) {
      throw new MockApiError('ASSISTANT_LIMIT_REACHED', 'You have used today’s messages.');
    }
    this.storage.setItem(
      ASSISTANT_USAGE_KEY,
      JSON.stringify({ date: tunisToday(new Date(this.now())), used: used + 1 }),
    );
    const reply = scriptedReply(body.messages, {
      locale: body.locale,
      today: tunisToday(new Date(this.now())),
      upcoming: this.upcoming(),
      films: this.catalogue.films,
      almostFull: (s) => this.almostFull(s),
      showtimeCard: (s) => this.assistantShowtime(s, body.locale),
      filmCard: (film) => this.filmSummary(film, body.locale),
      bestSeats: (s, partySize) => this.bestSeats(s, partySize),
    });
    return { ...reply, remaining: AI_GUEST_DAILY_LIMIT - used - 1 };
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
      title: demo.originalTitle,
      originalTitle: demo.originalTitle,
      year: demo.year,
      releaseDate: film.releaseDate,
      runtimeMinutes: demo.runtimeMinutes,
      ageRating: demo.ageRating,
      genres: film.genres.map((g) => ({ slug: g.slug, name: pickLocalized(g.name, locale) })),
      posterUrl: `/media/posters/${demo.slug}.svg`,
      status: this.filmStatus(film),
      formats: FORMAT_ORDER.filter((format) => formats.has(format)),
      rating: { average: demo.demoRating.average, count: demo.demoRating.count },
    };
  }

  private priceOf(showtime: MockShowtime, seatType: MockSeat['type']): number {
    const price = showtime.cinema.demo.prices.find(
      (p) => p.format === showtime.format && p.seatType === seatType,
    );
    if (!price)
      throw new Error(
        `No ${seatType} price for ${showtime.format} at ${showtime.cinema.demo.slug}`,
      );
    return price.priceTnd;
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
      status: 'scheduled',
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
        title: showtime.film.demo.originalTitle,
        posterUrl: `/media/posters/${showtime.film.demo.slug}.svg`,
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

  /* ---------- Rules ---------- */

  /** Showtimes that haven't started, in start order. */
  private upcoming(): MockShowtime[] {
    const now = this.now();
    return this.catalogue.showtimes.filter((s) => s.startsAtMs > now);
  }

  private salesOpen(showtime: MockShowtime): boolean {
    return showtime.startsAtMs > this.now();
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
    if (this.activeCheckoutId === checkout.id) this.activeCheckoutId = null;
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
    const active =
      this.activeCheckoutId === null ? undefined : this.checkouts.get(this.activeCheckoutId);
    if (active && active.expiresAt <= now) {
      this.endCheckout(active, 'expired');
      this.hub.publishCheckoutExpired({ checkoutId: active.id });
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

  private activeCheckout(): VisitorCheckout | undefined {
    if (this.activeCheckoutId === null) return undefined;
    const checkout = this.checkouts.get(this.activeCheckoutId);
    return checkout?.status === 'active' ? checkout : undefined;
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

  private assistantUsedToday(): number {
    try {
      const saved = JSON.parse(this.storage.getItem(ASSISTANT_USAGE_KEY) ?? 'null') as {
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
    if (!cinema) throw notFound('This cinema');
    return cinema;
  }

  private filmOr404(slug: string): MockFilm {
    const film = this.catalogue.filmBySlug.get(slug);
    if (!film) throw notFound('This film');
    return film;
  }

  private showtimeOr404(id: string): MockShowtime {
    const showtime = this.catalogue.showtimeById.get(id);
    if (!showtime) throw notFound('This showtime');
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
