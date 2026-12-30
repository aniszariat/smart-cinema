/**
 * The back office and door check-in of the mock API (docs/02 §6), following the rules of the
 * contract in `packages/shared/src/api/admin` and `checkin.ts`:
 *
 * - roles and cinema scope on every call: managers and door staff see their own cinema only, and
 *   another cinema's data answers 404; a wrong role answers 403 (docs/02 §5.3);
 * - every change is written to the audit log;
 * - showtimes follow BR-06 and BR-07 (overlap checks, cleaning included) and are cancelled, never
 *   edited; seat layouts are versioned (docs/03 §3); check-in follows docs/04 §11.
 *
 * Changes to the catalogue are saved in the browser (state.ts) and applied again on the next visit.
 */
import { deterministicUuid, tunisLocalToUtc, type DemoCinema } from '@smart-cinema/demo-data';
import {
  addDays,
  type adminBookingListQuerySchema,
  type adminFilmListQuerySchema,
  CHECK_IN_CLOSES_MINUTES_AFTER,
  CHECK_IN_OPENS_MINUTES_BEFORE,
  DEFAULT_PAGE_SIZE,
  normalizeForSearch,
  peopleCount,
  pickLocalized,
  tunisToday,
  type AdminBooking,
  type AdminBookingStatus,
  type AdminBookingSummary,
  type AdminCinema,
  type AdminCinemaSummary,
  type AdminFeedback,
  type AdminFilm,
  type AdminFilmSummary,
  type AdminScreen,
  type AdminSeat,
  type AdminShowtime,
  type AdminShowtimeDetail,
  type AgeRating,
  type AuditAction,
  type AuditEntityType,
  type AuditEntry,
  type AuditValue,
  type BulkShowtimesBody,
  type CheckinBooking,
  type CinemaInput,
  type CreateShowtimeBody,
  type FeedbackStatus,
  type FilmInput,
  type FilmStatus,
  type InviteStaffBody,
  type Locale,
  type LookupOutcome,
  type PlannerCinema,
  type PriceList,
  type SaveLayoutBody,
  type ScanResult,
  type ScreenInput,
  type ScreenLayout,
  type SeatType,
  type ShowtimeOverlapDetails,
  type StaffMember,
  type StaffRole,
  type TmdbResult,
  type UserRole,
} from '@smart-cinema/shared';

import type { z } from 'zod';

import type { MockAccounts, StoredUser } from '../accounts';
import {
  addShowtime,
  cinemaFormats,
  daysBetween,
  demoFromInput,
  filmInputOf,
  filmPosterUrl,
  filmTitle,
  FORMAT_ORDER,
  localMinutes,
  type Catalogue,
  type MockCinema,
  type MockFilm,
  type MockScreen,
  type MockSeat,
  type MockShowtime,
} from '../catalogue';
import { newReference, newTicketCode, type CustomerState, type StoredBooking } from '../customers';
import { MockApiError, notFound } from '../errors';
import { effectiveState, type SeatState } from '../inventory';
import type { KeyValueStore } from '../MockServer';
import {
  feedbackCsv,
  feedbackReport,
  occupancyCsv,
  occupancyReport,
  popularCsv,
  popularReport,
  revenueCsv,
  revenueReport,
  type ReportFeedback,
  type ReportLine,
} from './reports';
import {
  emptyAdminState,
  loadAdminState,
  saveAdminState,
  type AdminState,
  type StoredAudit,
  type StoredLayout,
} from './state';
import { FAKE_TMDB, type FakeTmdbFilm } from './tmdb';

/** What the back office needs from the rest of the mock server. */
export interface AdminHost {
  readonly catalogue: Catalogue;
  readonly accounts: MockAccounts;
  readonly storage: KeyValueStore;
  now(): number;
  customers(): CustomerState;
  saveCustomers(): void;
  /** The showtime's seat states, made on first look. */
  seatStates(showtime: MockShowtime): Map<string, SeatState>;
  /** Changes seats, then broadcasts the change. */
  setStates(showtime: MockShowtime, seats: MockSeat[], state: SeatState): void;
  /** Ends the visitors' active checkouts of a showtime (it was cancelled). */
  releaseCheckouts(showtime: MockShowtime): void;
  priceOf(showtime: MockShowtime, seatType: SeatType): number;
  /** Whether a TMDB key is set (the dev setting `tmdb`). */
  tmdbEnabled(): boolean;
}

export type SampleTicket =
  'valid' | 'already_used' | 'cancelled' | 'wrong_cinema' | 'too_early' | 'too_late' | 'unknown';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** People per booking, to count the bookings behind the seats sold before the demo starts. */
const PEOPLE_PER_BOOKING = 2.3;

const STAFF_ROLES: readonly UserRole[] = ['super_admin', 'cinema_manager', 'door_staff'];
const PLANNERS: readonly UserRole[] = ['super_admin', 'cinema_manager'];

type Changes = StoredAudit['changes'];

function invalid(path: string, message: string): MockApiError {
  return new MockApiError('VALIDATION_FAILED', 'The request is not valid.', {
    issues: [{ path, message }],
  });
}

function fullName(user: StoredUser): string {
  return `${user.firstName} ${user.lastName}`;
}

function slugify(text: string): string {
  return (
    normalizeForSearch(text)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'film'
  );
}

/** Field changes between two records, for the audit log. */
function changesOf<T extends Record<string, unknown>>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Changes {
  const value = (v: unknown): AuditValue =>
    v === undefined
      ? null
      : Array.isArray(v)
        ? v.join(', ')
        : typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null
          ? v
          : JSON.stringify(v);
  return fields
    .map((field) => ({ field, before: value(before[field]), after: value(after[field]) }))
    .filter((change) => change.before !== change.after);
}

function paged<T>(items: readonly T[], page = 1, pageSize = DEFAULT_PAGE_SIZE) {
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

function tunisDate(iso: string): string {
  return tunisToday(new Date(iso));
}

export class AdminMock {
  private readonly host: AdminHost;
  private state: AdminState;
  /** Every layout version of each screen, oldest first. */
  private readonly versions = new Map<string, MockScreen[]>();

  constructor(host: AdminHost) {
    this.host = host;
    for (const cinema of host.catalogue.cinemas) {
      for (const screen of cinema.screens) this.versions.set(screen.id, [screen]);
    }
    const saved = loadAdminState(host.storage);
    this.state = saved ?? this.initialState();
    this.applyState();
    if (!saved) this.save();
  }

  private get catalogue(): Catalogue {
    return this.host.catalogue;
  }

  private get now(): number {
    return this.host.now();
  }

  private save(): void {
    saveAdminState(this.host.storage, this.state);
  }

  /** Dev control: forgets the back-office changes. The catalogue is rebuilt on the next load. */
  reset(): void {
    this.state = this.initialState();
    this.save();
  }

  /* ---------- Access ---------- */

  /** The signed-in staff member; customers get FORBIDDEN. */
  staff(user: StoredUser): StoredUser {
    if (!user.role || !STAFF_ROLES.includes(user.role)) {
      throw new MockApiError('FORBIDDEN', 'This page is for cinema staff.');
    }
    return user;
  }

  private require(user: StoredUser, roles: readonly UserRole[]): void {
    if (!user.role || !roles.includes(user.role)) {
      throw new MockApiError('FORBIDDEN', 'Your role can’t do this.');
    }
  }

  private inScope(user: StoredUser, cinemaId: string): boolean {
    return user.role === 'super_admin' || user.cinemaId === cinemaId;
  }

  private cinemaById(id: string): MockCinema | undefined {
    return this.catalogue.cinemas.find((cinema) => cinema.id === id);
  }

  /** A cinema the user may see; another one answers 404. */
  private cinemaFor(user: StoredUser, id: string): MockCinema {
    const cinema = this.cinemaById(id);
    if (!cinema || !this.inScope(user, cinema.id)) throw notFound('This cinema');
    return cinema;
  }

  /** The cinemas a query covers: the user's own, or for a super admin all or the one asked for. */
  private cinemasFor(user: StoredUser, cinemaId?: string): MockCinema[] {
    if (cinemaId !== undefined) return [this.cinemaFor(user, cinemaId)];
    return user.role === 'super_admin'
      ? this.catalogue.cinemas
      : this.catalogue.cinemas.filter((cinema) => cinema.id === user.cinemaId);
  }

  private screenFor(user: StoredUser, screenId: string): MockScreen {
    for (const cinema of this.catalogue.cinemas) {
      const screen = cinema.screens.find((s) => s.id === screenId);
      if (screen && this.inScope(user, cinema.id)) return screen;
    }
    throw notFound('This screen');
  }

  private showtimeFor(user: StoredUser, id: string): MockShowtime {
    const showtime = this.catalogue.showtimeById.get(id);
    if (!showtime || !this.inScope(user, showtime.cinema.id)) throw notFound('This showtime');
    return showtime;
  }

  private bookingCinema(booking: StoredBooking): MockCinema | undefined {
    return this.catalogue.cinemaBySlug.get(booking.cinema);
  }

  private bookingFor(user: StoredUser, id: string): StoredBooking {
    const booking = this.host.customers().bookings.find((b) => b.id === id);
    const cinema = booking && this.bookingCinema(booking);
    if (!booking || !cinema || !this.inScope(user, cinema.id)) throw notFound('This booking');
    return booking;
  }

  /* ---------- Audit log ---------- */

  private audit(
    actor: StoredUser,
    action: AuditAction,
    entityType: AuditEntityType,
    entityId: string,
    cinema: MockCinema | null,
    subject: string,
    details: Record<string, AuditValue> = {},
    changes: Changes = [],
  ): void {
    const id = (this.state.audit.at(-1)?.id ?? 0) + 1;
    this.state.audit.push({
      id,
      createdAt: new Date(this.now).toISOString(),
      actor: { id: actor.id, name: fullName(actor), role: actor.role ?? 'customer' },
      action,
      entityType,
      entityId,
      cinema: cinema ? { id: cinema.id, name: cinema.demo.name } : null,
      subject,
      details,
      changes,
    });
  }

  auditLog(
    user: StoredUser,
    query: {
      actorId?: string;
      cinemaId?: string;
      entityType?: AuditEntityType;
      from?: string;
      to?: string;
      page: number;
      pageSize: number;
    },
  ) {
    this.require(user, ['super_admin']);
    const entries = [...this.state.audit]
      .reverse()
      .filter(
        (entry) =>
          (query.actorId === undefined || entry.actor.id === query.actorId) &&
          (query.cinemaId === undefined || entry.cinema?.id === query.cinemaId) &&
          (query.entityType === undefined || entry.entityType === query.entityType) &&
          (query.from === undefined || tunisDate(entry.createdAt) >= query.from) &&
          (query.to === undefined || tunisDate(entry.createdAt) <= query.to),
      )
      .map((entry): AuditEntry => ({ ...entry, id: String(entry.id) }));
    const actors = new Map(this.state.audit.map((e) => [e.actor.id, e.actor.name]));
    return {
      ...paged(entries, query.page, query.pageSize),
      actors: [...actors.entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /* ---------- Cinemas and screens ---------- */

  private screenView(screen: MockScreen): AdminScreen {
    return {
      id: screen.id,
      name: screen.name,
      formats: [...screen.formats],
      isActive: screen.isActive,
      capacity: screen.layout.capacity,
      coupleSeats: screen.seats.filter((seat) => seat.type === 'couple').length,
      layoutVersion: screen.layoutVersion,
      layoutSavedAt: screen.layoutVersion > 0 ? screen.layoutSavedAt : null,
    };
  }

  private cinemaSummary(cinema: MockCinema, locale: Locale): AdminCinemaSummary {
    return {
      id: cinema.id,
      slug: cinema.demo.slug,
      name: cinema.demo.name,
      city: { slug: cinema.city.slug, name: pickLocalized(cinema.city.name, locale) },
      address: cinema.demo.address,
      isActive: cinema.isActive,
      preshowMinutes: cinema.demo.preshowMinutes,
      cleaningMinutes: cinema.demo.cleaningMinutes,
      formats: cinema.formats,
      screenCount: cinema.screens.length,
    };
  }

  private cinemaView(cinema: MockCinema, locale: Locale): AdminCinema {
    const manager = this.host
      .customers()
      .users.find((u) => u.role === 'cinema_manager' && u.cinemaId === cinema.id && !u.disabledAt);
    return {
      ...this.cinemaSummary(cinema, locale),
      phone: cinema.demo.phone,
      latitude: cinema.demo.latitude,
      longitude: cinema.demo.longitude,
      screens: [...cinema.screens]
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map((screen) => this.screenView(screen)),
      manager: manager ? { id: manager.id, name: fullName(manager) } : null,
    };
  }

  cinemas(user: StoredUser, locale: Locale) {
    this.require(user, PLANNERS);
    return {
      cinemas: this.cinemasFor(user).map((cinema) => this.cinemaSummary(cinema, locale)),
      cities: this.catalogue.cities.map((city) => ({
        slug: city.slug,
        name: pickLocalized(city.name, locale),
      })),
    };
  }

  cinema(user: StoredUser, id: string, locale: Locale): AdminCinema {
    this.require(user, PLANNERS);
    return this.cinemaView(this.cinemaFor(user, id), locale);
  }

  private cityOf(slug: string) {
    const city = this.catalogue.cities.find((c) => c.slug === slug);
    if (!city) throw invalid('citySlug', 'Unknown city');
    return city;
  }

  private applyCinemaInput(cinema: MockCinema, input: CinemaInput): void {
    cinema.city = this.cityOf(input.citySlug);
    cinema.demo = {
      ...cinema.demo,
      name: input.name,
      city: input.citySlug,
      address: input.address,
      phone: input.phone,
      latitude: input.latitude,
      longitude: input.longitude,
      preshowMinutes: input.preshowMinutes,
      cleaningMinutes: input.cleaningMinutes,
    };
    cinema.isActive = input.isActive;
  }

  private cinemaInputOf(cinema: MockCinema): CinemaInput {
    const { demo } = cinema;
    return {
      name: demo.name,
      citySlug: demo.city,
      address: demo.address,
      phone: demo.phone,
      latitude: demo.latitude,
      longitude: demo.longitude,
      preshowMinutes: demo.preshowMinutes,
      cleaningMinutes: demo.cleaningMinutes,
      isActive: cinema.isActive,
    };
  }

  private newCinema(id: string, slug: string, input: CinemaInput): MockCinema {
    const demo: DemoCinema = {
      slug,
      name: input.name,
      city: input.citySlug,
      address: input.address,
      phone: input.phone,
      latitude: input.latitude,
      longitude: input.longitude,
      preshowMinutes: input.preshowMinutes,
      cleaningMinutes: input.cleaningMinutes,
      screens: [],
      prices: [],
    };
    const cinema: MockCinema = {
      id,
      demo,
      city: this.cityOf(input.citySlug),
      screens: [],
      formats: [],
      prices: [],
      isActive: input.isActive,
    };
    this.catalogue.cinemas.push(cinema);
    this.catalogue.cinemaBySlug.set(slug, cinema);
    return cinema;
  }

  createCinema(user: StoredUser, input: CinemaInput, locale: Locale): AdminCinema {
    this.require(user, ['super_admin']);
    let slug = slugify(input.name);
    for (let n = 2; this.catalogue.cinemaBySlug.has(slug); n++)
      slug = `${slugify(input.name)}-${String(n)}`;
    const cinema = this.newCinema(crypto.randomUUID(), slug, input);
    this.state.cinemas[cinema.id] = { ...input, id: cinema.id, slug, created: true };
    this.audit(user, 'cinema.created', 'cinema', cinema.id, cinema, input.name);
    this.save();
    return this.cinemaView(cinema, locale);
  }

  updateCinema(user: StoredUser, id: string, input: CinemaInput, locale: Locale): AdminCinema {
    this.require(user, ['super_admin']);
    const cinema = this.cinemaFor(user, id);
    const before = this.cinemaInputOf(cinema);
    this.applyCinemaInput(cinema, input);
    this.state.cinemas[cinema.id] = {
      ...input,
      id: cinema.id,
      slug: cinema.demo.slug,
      created: this.state.cinemas[cinema.id]?.created ?? false,
    };
    const changes = changesOf(before, input, [
      'name',
      'citySlug',
      'address',
      'phone',
      'latitude',
      'longitude',
      'preshowMinutes',
      'cleaningMinutes',
      'isActive',
    ]);
    if (changes.length) {
      this.audit(user, 'cinema.updated', 'cinema', cinema.id, cinema, input.name, {}, changes);
    }
    this.save();
    return this.cinemaView(cinema, locale);
  }

  private assertScreenName(cinema: MockCinema, name: string, except?: string): void {
    const taken = cinema.screens.some(
      (s) => s.id !== except && s.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    if (taken) throw invalid('name', 'Another screen of this cinema has this name');
  }

  createScreen(user: StoredUser, cinemaId: string, input: ScreenInput): AdminScreen {
    this.require(user, PLANNERS);
    const cinema = this.cinemaFor(user, cinemaId);
    this.assertScreenName(cinema, input.name);
    const id = crypto.randomUUID();
    const screen = this.emptyScreen(id, cinema.id, input);
    cinema.screens.push(screen);
    this.versions.set(id, [screen]);
    cinema.formats = cinemaFormats(cinema.screens);
    this.state.screens[id] = { ...input, id, cinemaId: cinema.id, created: true };
    this.audit(user, 'screen.created', 'screen', id, cinema, input.name);
    this.save();
    return this.screenView(screen);
  }

  updateScreen(user: StoredUser, cinemaId: string, screenId: string, input: ScreenInput) {
    this.require(user, PLANNERS);
    const cinema = this.cinemaFor(user, cinemaId);
    const screen = cinema.screens.find((s) => s.id === screenId);
    if (!screen) throw notFound('This screen');
    this.assertScreenName(cinema, input.name, screen.id);
    const before = { name: screen.name, formats: [...screen.formats], isActive: screen.isActive };
    // Name, formats and status belong to the screen, so every layout version follows.
    for (const version of this.versions.get(screen.id) ?? [screen]) {
      version.name = input.name;
      version.formats = [...input.formats];
      version.isActive = input.isActive;
    }
    cinema.formats = cinemaFormats(cinema.screens);
    this.state.screens[screen.id] = {
      ...input,
      id: screen.id,
      cinemaId: cinema.id,
      created: this.state.screens[screen.id]?.created ?? false,
    };
    const changes = changesOf(before, input, ['name', 'formats', 'isActive']);
    if (changes.length) {
      this.audit(user, 'screen.updated', 'screen', screen.id, cinema, input.name, {}, changes);
    }
    this.save();
    return this.screenView(screen);
  }

  private emptyScreen(id: string, cinemaId: string, input: ScreenInput): MockScreen {
    return {
      id,
      cinemaId,
      name: input.name,
      formats: [...input.formats],
      isActive: input.isActive,
      layout: { rows: 0, columns: 0, capacity: 0 },
      seats: [],
      seatsById: new Map(),
      layoutVersion: 0,
      layoutSavedAt: new Date(this.now).toISOString(),
      layoutSavedBy: null,
    };
  }

  /* ---------- Seat layouts ---------- */

  private screenFromLayout(base: MockScreen, layout: StoredLayout): MockScreen {
    const seats = [...layout.seats]
      .sort((a, b) => a.gridRow - b.gridRow || a.gridCol - b.gridCol)
      .map((seat): MockSeat => ({
        id: deterministicUuid(
          `seat|${base.id}|v${String(layout.version)}|${seat.row.toUpperCase()}${String(seat.number)}`,
        ),
        row: seat.row.toUpperCase(),
        number: seat.number,
        gridRow: seat.gridRow,
        gridCol: seat.gridCol,
        type: seat.type,
        capacity: seat.type === 'couple' ? 2 : 1,
      }));
    return {
      ...base,
      layout: {
        rows: layout.rows,
        columns: layout.columns,
        capacity: peopleCount(seats),
      },
      seats,
      seatsById: new Map(seats.map((seat) => [seat.id, seat])),
      layoutVersion: layout.version,
      layoutSavedAt: layout.savedAt,
      layoutSavedBy: layout.savedBy,
    };
  }

  private layoutView(screen: MockScreen): ScreenLayout {
    const cinema = this.cinemaById(screen.cinemaId);
    const versions = this.versions.get(screen.id) ?? [screen];
    const upcoming = this.catalogue.showtimes.filter(
      (s) => s.status === 'scheduled' && s.startsAtMs > this.now && s.screen.id === screen.id,
    );
    return {
      screen: {
        id: screen.id,
        name: screen.name,
        cinema: { id: screen.cinemaId, name: cinema?.demo.name ?? '' },
      },
      version: screen.layoutVersion,
      rows: screen.layout.rows,
      columns: screen.layout.columns,
      seats: [...screen.seats]
        .sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number)
        .map((seat) => ({
          id: seat.id,
          row: seat.row,
          number: seat.number,
          gridRow: seat.gridRow,
          gridCol: seat.gridCol,
          type: seat.type,
          capacity: seat.capacity,
        })),
      versions: versions
        .filter((version) => version.layoutVersion > 0)
        .map((version) => ({
          version: version.layoutVersion,
          savedAt: version.layoutSavedAt,
          savedBy: this.nameOf(version.layoutSavedBy),
          capacity: version.layout.capacity,
          upcomingShowtimes: upcoming.filter((s) => s.screen === version).length,
        }))
        .reverse(),
    };
  }

  layout(user: StoredUser, screenId: string): ScreenLayout {
    this.require(user, PLANNERS);
    return this.layoutView(this.screenFor(user, screenId));
  }

  saveLayout(user: StoredUser, screenId: string, body: SaveLayoutBody): ScreenLayout {
    this.require(user, PLANNERS);
    const current = this.screenFor(user, screenId);
    const cinema = this.cinemaById(current.cinemaId);
    if (!cinema) throw notFound('This screen');
    const stored: StoredLayout = {
      screenId,
      version: current.layoutVersion + 1,
      rows: body.rows,
      columns: body.columns,
      seats: body.seats,
      savedAt: new Date(this.now).toISOString(),
      savedBy: user.id,
    };
    const screen = this.installLayout(cinema, current, stored);
    this.state.layouts.push(stored);
    this.audit(user, 'layout.saved', 'layout', screen.id, cinema, screen.name, {
      version: stored.version,
      seats: screen.layout.capacity,
    });
    this.save();
    return this.layoutView(screen);
  }

  private installLayout(cinema: MockCinema, current: MockScreen, layout: StoredLayout) {
    const screen = this.screenFromLayout(current, layout);
    cinema.screens = cinema.screens.map((s) => (s.id === screen.id ? screen : s));
    this.versions.set(screen.id, [...(this.versions.get(screen.id) ?? []), screen]);
    cinema.formats = cinemaFormats(cinema.screens);
    return screen;
  }

  /* ---------- Price lists ---------- */

  private priceList(cinema: MockCinema): PriceList {
    const formats = cinema.formats;
    return {
      formats,
      prices: [...cinema.prices].sort(
        (a, b) =>
          FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format) ||
          a.seatType.localeCompare(b.seatType),
      ),
    };
  }

  prices(user: StoredUser, cinemaId: string): PriceList {
    this.require(user, PLANNERS);
    return this.priceList(this.cinemaFor(user, cinemaId));
  }

  updatePrices(user: StoredUser, cinemaId: string, prices: PriceList['prices']): PriceList {
    this.require(user, PLANNERS);
    const cinema = this.cinemaFor(user, cinemaId);
    const keys = new Set(prices.map((p) => `${p.format}|${p.seatType}`));
    if (keys.size !== prices.length) throw invalid('prices', 'List each price once');
    const missing = cinema.formats.find((format) => !keys.has(`${format}|standard`));
    if (missing) throw invalid('prices', `A standard price for ${missing} is needed`);
    // Field codes as the contract names them: price.3D.standard.
    const label = (p: { format: string; seatType: string }) => `price.${p.format}.${p.seatType}`;
    const before = Object.fromEntries(cinema.prices.map((p) => [label(p), p.priceTnd]));
    const after = Object.fromEntries(prices.map((p) => [label(p), p.priceTnd]));
    const changes = changesOf(before, after, [
      ...new Set([...Object.keys(before), ...Object.keys(after)]),
    ]);
    cinema.prices = prices.map((p) => ({ ...p }));
    this.state.prices[cinema.id] = cinema.prices;
    if (changes.length) {
      this.audit(
        user,
        'price_list.updated',
        'price_list',
        cinema.id,
        cinema,
        cinema.demo.name,
        {},
        changes,
      );
    }
    this.save();
    return this.priceList(cinema);
  }

  /* ---------- Films ---------- */

  private scheduledUpcoming(): MockShowtime[] {
    return this.catalogue.showtimes.filter(
      (s) => s.status === 'scheduled' && s.startsAtMs > this.now,
    );
  }

  private filmStatus(film: MockFilm): FilmStatus {
    if (film.releaseDate > this.catalogue.today) return 'coming_soon';
    return this.scheduledUpcoming().some((s) => s.film === film) ? 'now_showing' : 'not_showing';
  }

  private filmSummary(film: MockFilm, locale: Locale): AdminFilmSummary {
    const input = filmInputOf(film);
    const done = (l: Locale) =>
      input.texts[l].title.trim() !== '' && input.texts[l].synopsis.trim() !== '';
    return {
      id: film.id,
      slug: film.demo.slug,
      title: filmTitle(film, locale),
      originalTitle: film.demo.originalTitle,
      year: film.demo.year,
      directors: [...film.demo.directors],
      releaseDate: film.releaseDate,
      runtimeMinutes: film.demo.runtimeMinutes,
      ageRating: film.demo.ageRating,
      genres: film.genres.map((g) => ({ slug: g.slug, name: pickLocalized(g.name, locale) })),
      status: this.filmStatus(film),
      isPublished: film.isPublished,
      translations: { fr: done('fr'), ar: done('ar'), en: done('en'), de: done('de') },
      source: film.source,
      posterUrl: filmPosterUrl(film),
    };
  }

  private filmView(film: MockFilm): AdminFilm {
    const upcoming = this.scheduledUpcoming().filter((s) => s.film === film);
    return {
      ...filmInputOf(film),
      id: film.id,
      slug: film.demo.slug,
      status: this.filmStatus(film),
      source: film.source,
      tmdbId: film.tmdbId,
      importedAt: film.importedAt,
      upcomingShowtimes: upcoming.length,
      showingCinemas: new Set(upcoming.map((s) => s.cinema.id)).size,
    };
  }

  private filmFor(id: string): MockFilm {
    const film = this.catalogue.films.find((f) => f.id === id);
    if (!film) throw notFound('This film');
    return film;
  }

  films(user: StoredUser, query: z.infer<typeof adminFilmListQuerySchema>, locale: Locale) {
    this.require(user, PLANNERS);
    const words = query.q ? normalizeForSearch(query.q).split(/\s+/).filter(Boolean) : [];
    const items = this.catalogue.films
      .map((film) => ({ film, summary: this.filmSummary(film, locale) }))
      .filter(({ film, summary }) => {
        const haystack = normalizeForSearch(
          [summary.title, summary.originalTitle, ...summary.directors, ...film.demo.cast].join(' '),
        );
        const missing = Object.values(summary.translations).some((done) => !done);
        return (
          words.every((word) => haystack.includes(word)) &&
          (query.genre === undefined || film.genres.some((g) => g.slug === query.genre)) &&
          (!query.missing || missing) &&
          (query.status === undefined ||
            (query.status === 'unpublished'
              ? !film.isPublished
              : film.isPublished && summary.status === query.status))
        );
      })
      .map(({ summary }) => summary)
      // Newest release first, as the contract says; same-day releases by title.
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.title.localeCompare(b.title));
    return { ...paged(items, query.page, query.pageSize), tmdbEnabled: this.host.tmdbEnabled() };
  }

  film(user: StoredUser, id: string): AdminFilm {
    this.require(user, PLANNERS);
    return this.filmView(this.filmFor(id));
  }

  private assertGenres(genres: readonly string[]): void {
    const unknown = genres.find((slug) => !this.catalogue.genres.some((g) => g.slug === slug));
    if (unknown) throw invalid('genres', `Unknown genre ${unknown}`);
  }

  private applyFilmInput(film: MockFilm, input: FilmInput): void {
    film.demo = demoFromInput(input, film.demo.slug, this.catalogue.today, film.demo);
    film.releaseDate = input.releaseDate;
    film.genres = input.genres.flatMap(
      (slug) => this.catalogue.genres.find((g) => g.slug === slug) ?? [],
    );
    film.isPublished = input.isPublished;
    film.input = { ...input };
  }

  private newFilm(
    id: string,
    slug: string,
    input: FilmInput,
    source: MockFilm['source'],
    tmdbId: number | null,
    importedAt: string | null,
  ): MockFilm {
    const film: MockFilm = {
      id,
      demo: demoFromInput(input, slug, this.catalogue.today),
      releaseDate: input.releaseDate,
      genres: [],
      isPublished: input.isPublished,
      source,
      tmdbId,
      importedAt,
      input: null,
    };
    this.applyFilmInput(film, input);
    this.catalogue.films.push(film);
    this.catalogue.filmBySlug.set(slug, film);
    return film;
  }

  private newFilmSlug(input: FilmInput): string {
    const base = slugify(`${input.originalTitle} ${String(input.year)}`);
    let slug = base;
    for (let n = 2; this.catalogue.filmBySlug.has(slug); n++) slug = `${base}-${String(n)}`;
    return slug;
  }

  createFilm(user: StoredUser, input: FilmInput): AdminFilm {
    this.require(user, ['super_admin']);
    this.assertGenres(input.genres);
    const slug = this.newFilmSlug(input);
    const film = this.newFilm(crypto.randomUUID(), slug, input, 'manual', null, null);
    this.state.films[film.id] = {
      id: film.id,
      slug,
      input,
      source: 'manual',
      tmdbId: null,
      importedAt: null,
      created: true,
    };
    this.audit(user, 'film.created', 'film', film.id, null, input.originalTitle);
    this.save();
    return this.filmView(film);
  }

  updateFilm(user: StoredUser, id: string, input: FilmInput): AdminFilm {
    this.require(user, ['super_admin']);
    this.assertGenres(input.genres);
    const film = this.filmFor(id);
    const before = filmInputOf(film);
    this.applyFilmInput(film, input);
    const previous = this.state.films[film.id];
    this.state.films[film.id] = {
      id: film.id,
      slug: film.demo.slug,
      input,
      source: film.source,
      tmdbId: film.tmdbId,
      importedAt: film.importedAt,
      created: previous?.created ?? false,
    };
    const flat = (value: FilmInput) => ({
      ...value,
      texts: undefined,
      credits: undefined,
      titleFr: value.texts.fr.title,
      titleAr: value.texts.ar.title,
      titleEn: value.texts.en.title,
      titleDe: value.texts.de.title,
      synopsisFr: value.texts.fr.synopsis,
      synopsisAr: value.texts.ar.synopsis,
      synopsisEn: value.texts.en.synopsis,
      synopsisDe: value.texts.de.synopsis,
      people: value.credits.map((c) => `${c.role}:${c.name}`).join(', '),
    });
    const changes = changesOf(flat(before), flat(input), [
      'originalTitle',
      'originalLanguage',
      'year',
      'releaseDate',
      'runtimeMinutes',
      'ageRating',
      'genres',
      'titleFr',
      'titleAr',
      'titleEn',
      'titleDe',
      'synopsisFr',
      'synopsisAr',
      'synopsisEn',
      'synopsisDe',
      'people',
      'posterUrl',
      'backdropUrl',
      'trailerUrl',
      'isPublished',
    ]).map((change) =>
      // Long texts would swamp the log: say that a synopsis changed, not what it says.
      change.field.startsWith('synopsis') ? { ...change, before: null, after: null } : change,
    );
    if (changes.length) {
      this.audit(user, 'film.updated', 'film', film.id, null, input.originalTitle, {}, changes);
    }
    this.save();
    return this.filmView(film);
  }

  /* ---------- TMDB import (a fake: docs/02 §9) ---------- */

  private assertTmdb(): void {
    if (!this.host.tmdbEnabled()) throw notFound('The TMDB import');
  }

  private tmdbFilmId(entry: FakeTmdbFilm): string | null {
    const film = this.catalogue.films.find(
      (f) =>
        f.tmdbId === entry.tmdbId ||
        (entry.catalogue !== undefined && f.demo.slug === entry.catalogue),
    );
    return film?.id ?? null;
  }

  searchTmdb(user: StoredUser, q: string, locale: Locale): { results: TmdbResult[] } {
    this.require(user, ['super_admin']);
    this.assertTmdb();
    const words = normalizeForSearch(q).split(/\s+/).filter(Boolean);
    const results = FAKE_TMDB.filter((entry) => {
      const haystack = normalizeForSearch(`${entry.title} ${entry.originalTitle}`);
      return words.every((word) => haystack.includes(word));
    }).map((entry): TmdbResult => ({
      tmdbId: entry.tmdbId,
      title: entry.titles[locale] || entry.title,
      originalTitle: entry.originalTitle,
      year: entry.year,
      directors: [...entry.directors],
      runtimeMinutes: entry.runtimeMinutes,
      genres: entry.genres.flatMap((slug) => {
        const genre = this.catalogue.genres.find((g) => g.slug === slug);
        return genre ? [{ slug, name: pickLocalized(genre.name, locale) }] : [];
      }),
      cast: entry.cast.map((member) => member.name),
      synopsis: entry.synopses[locale] || entry.synopses.en,
      posterUrl: null,
      texts: {
        fr: Boolean(entry.titles.fr && entry.synopses.fr),
        ar: Boolean(entry.titles.ar && entry.synopses.ar),
        en: Boolean(entry.titles.en && entry.synopses.en),
        de: Boolean(entry.titles.de && entry.synopses.de),
      },
      filmId: this.tmdbFilmId(entry),
    }));
    return { results };
  }

  importTmdb(user: StoredUser, tmdbId: number, ageRating: AgeRating): AdminFilm {
    this.require(user, ['super_admin']);
    this.assertTmdb();
    const entry = FAKE_TMDB.find((e) => e.tmdbId === tmdbId);
    if (!entry) throw notFound('This TMDB film');
    const existing = this.tmdbFilmId(entry);
    if (existing) {
      throw new MockApiError('FILM_EXISTS', 'This film is already in the catalogue.', {
        filmId: existing,
      });
    }
    const text = (l: Locale) => ({ title: entry.titles[l], synopsis: entry.synopses[l] });
    const input: FilmInput = {
      originalTitle: entry.originalTitle,
      originalLanguage: entry.originalLanguage,
      year: entry.year,
      releaseDate: entry.releaseDate,
      runtimeMinutes: entry.runtimeMinutes,
      ageRating,
      genres: entry.genres.filter((slug) => this.catalogue.genres.some((g) => g.slug === slug)),
      texts: {
        fr: text('fr'),
        ar: text('ar'),
        en: { ...text('en'), title: entry.title },
        de: text('de'),
      },
      credits: [
        ...entry.directors.map((name) => ({ role: 'director' as const, name, character: null })),
        ...entry.cast.map((m) => ({ role: 'cast' as const, name: m.name, character: m.character })),
      ],
      posterUrl: null,
      backdropUrl: null,
      trailerUrl: null,
      isPublished: false,
    };
    const slug = this.newFilmSlug(input);
    const importedAt = new Date(this.now).toISOString();
    const film = this.newFilm(crypto.randomUUID(), slug, input, 'tmdb', tmdbId, importedAt);
    this.state.films[film.id] = {
      id: film.id,
      slug,
      input,
      source: 'tmdb',
      tmdbId,
      importedAt,
      created: true,
    };
    this.audit(user, 'film.imported', 'film', film.id, null, entry.originalTitle);
    this.save();
    return this.filmView(film);
  }

  /* ---------- Showtimes ---------- */

  private people(showtime: MockShowtime) {
    const now = this.now;
    const states = this.host.seatStates(showtime);
    let booked = 0;
    let held = 0;
    let blocked = 0;
    let revenue = 0;
    for (const seat of showtime.screen.seats) {
      const state = effectiveState(states.get(seat.id), now);
      if (state.status === 'booked') {
        booked += seat.capacity;
        revenue += this.safePrice(showtime, seat.type);
      } else if (state.status === 'held') held += seat.capacity;
      else if (state.status === 'blocked') blocked += 1;
    }
    return { booked, held, blocked, revenue };
  }

  private safePrice(showtime: MockShowtime, seatType: SeatType): number {
    try {
      return this.host.priceOf(showtime, seatType);
    } catch {
      return 0;
    }
  }

  /** Saved bookings of the showtime that still count. */
  private storedBookings(showtime: MockShowtime): StoredBooking[] {
    return this.host
      .customers()
      .bookings.filter((b) => b.showtimeId === showtime.id && b.status === 'confirmed');
  }

  /** Bookings behind the seats sold: the saved ones, and an estimate for the seeded sales. */
  private bookingCount(showtime: MockShowtime, booked: number): number {
    const stored = this.storedBookings(showtime);
    const storedPeople = stored.reduce((sum, b) => sum + peopleCount(b.seats), 0);
    return stored.length + Math.round(Math.max(0, booked - storedPeople) / PEOPLE_PER_BOOKING);
  }

  private showtimeView(showtime: MockShowtime, locale: Locale): AdminShowtime {
    return {
      id: showtime.id,
      film: {
        id: showtime.film.id,
        title: filmTitle(showtime.film, locale),
        runtimeMinutes: showtime.film.demo.runtimeMinutes,
      },
      cinema: { id: showtime.cinema.id, name: showtime.cinema.demo.name },
      screen: { id: showtime.screen.id, name: showtime.screen.name },
      startsAt: showtime.startsAt,
      endsAt: showtime.endsAt,
      blockedUntil: showtime.blockedUntil,
      format: showtime.format,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
      version: showtime.version,
      status: showtime.status,
      bookedPeople: this.people(showtime).booked,
      capacity: showtime.screen.layout.capacity,
      layoutVersion: showtime.screen.layoutVersion,
    };
  }

  private showtimeDetail(showtime: MockShowtime, locale: Locale): AdminShowtimeDetail {
    const { booked, held, blocked, revenue } = this.people(showtime);
    const states = this.host.seatStates(showtime);
    const open = showtime.status === 'scheduled' && showtime.startsAtMs > this.now;
    const cancelled = this.state.cancelled[showtime.id];
    return {
      ...this.showtimeView(showtime, locale),
      heldPeople: held,
      blockedSeats: blocked,
      bookings: this.bookingCount(showtime, booked),
      revenueTnd: revenue,
      seatMap: {
        rows: showtime.screen.layout.rows,
        columns: showtime.screen.layout.columns,
        seats: showtime.screen.seats.map((seat): AdminSeat => ({
          id: seat.id,
          row: seat.row,
          number: seat.number,
          gridRow: seat.gridRow,
          gridCol: seat.gridCol,
          type: seat.type,
          capacity: seat.capacity,
          status: effectiveState(states.get(seat.id), this.now).status,
        })),
      },
      canCancel: open,
      canBlockSeats: open,
      cancelledAt: cancelled?.at ?? null,
      cancelledBy: cancelled ? this.nameOf(cancelled.by) : null,
      refundedBookings: cancelled?.refunded ?? 0,
    };
  }

  private nameOf(userId: string | null | undefined): string | null {
    const user = userId ? this.host.accounts.byId(userId) : undefined;
    return user ? fullName(user) : null;
  }

  private allShowtimes(): MockShowtime[] {
    return [...this.catalogue.past, ...this.catalogue.showtimes];
  }

  planner(user: StoredUser, date: string, cinemaId: string | undefined, locale: Locale) {
    this.require(user, PLANNERS);
    const cinemas = this.cinemasFor(user, cinemaId);
    const ids = new Set(cinemas.map((c) => c.id));
    const showtimes = this.allShowtimes().filter((s) => s.date === date && ids.has(s.cinema.id));
    return {
      date,
      cinemas: cinemas.map((cinema): PlannerCinema => ({
        id: cinema.id,
        name: cinema.demo.name,
        preshowMinutes: cinema.demo.preshowMinutes,
        cleaningMinutes: cinema.demo.cleaningMinutes,
        screens: [...cinema.screens]
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
          .map((screen) => ({
            id: screen.id,
            name: screen.name,
            formats: [...screen.formats],
            layoutVersion: screen.layoutVersion,
            capacity: screen.layout.capacity,
          })),
      })),
      showtimes: showtimes.map((s) => this.showtimeView(s, locale)),
    };
  }

  showtime(user: StoredUser, id: string, locale: Locale): AdminShowtimeDetail {
    this.require(user, PLANNERS);
    return this.showtimeDetail(this.showtimeFor(user, id), locale);
  }

  /** Checks a new showtime's film, screen, format and start; returns what it needs. */
  private planShowtime(user: StoredUser, body: Omit<CreateShowtimeBody, 'startsAt'>) {
    const screen = this.screenFor(user, body.screenId);
    const cinema = this.cinemaById(screen.cinemaId);
    if (!cinema) throw notFound('This screen');
    const film = this.catalogue.films.find((f) => f.id === body.filmId);
    if (!film) throw invalid('filmId', 'Unknown film');
    if (!screen.isActive || screen.layoutVersion === 0 || screen.seats.length === 0) {
      throw invalid('screenId', 'This screen has no seat layout or is turned off');
    }
    if (!screen.formats.includes(body.format)) {
      throw invalid('format', 'This screen doesn’t show this format');
    }
    const priced = (type: SeatType) =>
      cinema.prices.some((p) => p.format === body.format && p.seatType === type);
    if (
      !priced('standard') ||
      (screen.seats.some((s) => s.type === 'couple') && !priced('couple'))
    ) {
      throw invalid('format', 'The price list has no price for this format');
    }
    return { screen, cinema, film };
  }

  private buildShowtime(
    id: string,
    plan: { screen: MockScreen; cinema: MockCinema; film: MockFilm },
    startsAtMs: number,
    body: Pick<CreateShowtimeBody, 'format' | 'audioLanguage' | 'subtitleLanguage'>,
  ): MockShowtime {
    const { screen, cinema, film } = plan;
    const startsAt = new Date(startsAtMs).toISOString();
    const endsAtMs = startsAtMs + (cinema.demo.preshowMinutes + film.demo.runtimeMinutes) * MINUTE;
    const date = tunisDate(startsAt);
    return {
      id,
      film,
      cinema,
      screen,
      date,
      dayOffset: daysBetween(this.catalogue.today, date),
      localStart: localMinutes(startsAt),
      startsAt,
      endsAt: new Date(endsAtMs).toISOString(),
      startsAtMs,
      blockedUntil: new Date(endsAtMs + cinema.demo.cleaningMinutes * MINUTE).toISOString(),
      format: body.format,
      audioLanguage: body.audioLanguage,
      subtitleLanguage: body.subtitleLanguage,
      version: body.audioLanguage === film.demo.originalLanguage ? 'original' : 'dubbed',
      status: 'scheduled',
      seeded: false,
    };
  }

  private assertStart(startsAtMs: number, path: string): void {
    if (startsAtMs <= this.now) throw invalid(path, 'The start is in the past');
    if (startsAtMs > this.now + 366 * DAY)
      throw invalid(path, 'The start is more than a year away');
  }

  /** The scheduled showtimes on the same screen that a new one would overlap (BR-07). */
  private clashes(candidate: MockShowtime): ShowtimeOverlapDetails['clashes'] {
    const start = candidate.startsAtMs;
    const end = Date.parse(candidate.blockedUntil);
    return this.allShowtimes()
      .filter(
        (other) =>
          other.status === 'scheduled' &&
          other.screen.id === candidate.screen.id &&
          other.startsAtMs < end &&
          start < Date.parse(other.blockedUntil),
      )
      .map((other) => ({
        date: candidate.date,
        showtimeId: other.id,
        filmTitle: filmTitle(other.film, 'en'),
        startsAt: other.startsAt,
        endsAt: other.endsAt,
        blockedUntil: other.blockedUntil,
      }));
  }

  private overlap(clashes: ShowtimeOverlapDetails['clashes']): MockApiError {
    return new MockApiError('SHOWTIME_OVERLAP', 'This screen is busy at that time.', { clashes });
  }

  private storeShowtime(showtime: MockShowtime): void {
    addShowtime(this.catalogue, showtime);
    this.state.showtimes.push({
      id: showtime.id,
      filmId: showtime.film.id,
      screenId: showtime.screen.id,
      layoutVersion: showtime.screen.layoutVersion,
      startsAt: showtime.startsAt,
      format: showtime.format,
      audioLanguage: showtime.audioLanguage,
      subtitleLanguage: showtime.subtitleLanguage,
    });
  }

  createShowtime(user: StoredUser, body: CreateShowtimeBody, locale: Locale): AdminShowtime {
    this.require(user, PLANNERS);
    const plan = this.planShowtime(user, body);
    const startsAtMs = Date.parse(body.startsAt);
    this.assertStart(startsAtMs, 'startsAt');
    const showtime = this.buildShowtime(crypto.randomUUID(), plan, startsAtMs, body);
    const clashes = this.clashes(showtime);
    if (clashes.length) throw this.overlap(clashes);
    this.storeShowtime(showtime);
    this.audit(
      user,
      'showtime.created',
      'showtime',
      showtime.id,
      plan.cinema,
      filmTitle(plan.film, 'en'),
      {
        screen: plan.screen.name,
        startsAt: showtime.startsAt,
      },
    );
    this.save();
    return this.showtimeView(showtime, locale);
  }

  createShowtimes(user: StoredUser, body: BulkShowtimesBody, locale: Locale): AdminShowtime[] {
    this.require(user, PLANNERS);
    const plan = this.planShowtime(user, body);
    const [hours = 0, minutes = 0] = body.time.split(':').map(Number);
    const showtimes: MockShowtime[] = [];
    for (let date = body.from; date <= body.to; date = addDays(date, 1)) {
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      if (!body.weekdays.includes(weekday)) continue;
      const startsAtMs = tunisLocalToUtc(date, hours * 60 + minutes).getTime();
      this.assertStart(startsAtMs, 'from');
      showtimes.push(this.buildShowtime(crypto.randomUUID(), plan, startsAtMs, body));
    }
    if (!showtimes.length) throw invalid('weekdays', 'None of these days falls in the dates');
    const clashes = showtimes.flatMap((showtime) => this.clashes(showtime));
    if (clashes.length) throw this.overlap(clashes);
    for (const showtime of showtimes) this.storeShowtime(showtime);
    this.audit(
      user,
      'showtime.bulk_created',
      'showtime',
      showtimes[0]?.id ?? plan.screen.id,
      plan.cinema,
      filmTitle(plan.film, 'en'),
      {
        screen: plan.screen.name,
        count: showtimes.length,
        from: body.from,
        to: body.to,
        time: body.time,
      },
    );
    this.save();
    return showtimes.map((s) => this.showtimeView(s, locale));
  }

  cancelShowtime(user: StoredUser, id: string, locale: Locale): AdminShowtimeDetail {
    this.require(user, PLANNERS);
    const showtime = this.showtimeFor(user, id);
    if (showtime.status !== 'scheduled' || showtime.startsAtMs <= this.now) {
      throw new MockApiError('CANCELLATION_CLOSED', 'This showtime has started or was cancelled.');
    }
    const { booked, revenue } = this.people(showtime);
    const bookings = this.bookingCount(showtime, booked);
    const at = new Date(this.now).toISOString();
    for (const booking of this.storedBookings(showtime)) {
      this.cancelStored(booking, 'showtime_cancelled', user, at);
    }
    // Every ticket sold is refunded: the saved bookings above, and the seeded sales with them.
    const refundTnd = revenue;
    showtime.status = 'cancelled';
    this.host.releaseCheckouts(showtime);
    const states = this.host.seatStates(showtime);
    this.host.setStates(
      showtime,
      showtime.screen.seats.filter((seat) => states.get(seat.id)?.status === 'booked'),
      { status: 'available' },
    );
    this.state.cancelled[showtime.id] = { at, by: user.id, refunded: bookings };
    this.audit(
      user,
      'showtime.cancelled',
      'showtime',
      showtime.id,
      showtime.cinema,
      filmTitle(showtime.film, 'en'),
      { screen: showtime.screen.name, startsAt: showtime.startsAt, count: bookings, refundTnd },
    );
    this.host.saveCustomers();
    this.save();
    return this.showtimeDetail(showtime, locale);
  }

  setBlockedSeats(user: StoredUser, id: string, seatIds: string[], locale: Locale) {
    this.require(user, PLANNERS);
    const showtime = this.showtimeFor(user, id);
    if (showtime.status !== 'scheduled' || showtime.startsAtMs <= this.now) {
      throw new MockApiError('SALES_CLOSED', 'This showtime has started or was cancelled.');
    }
    const wanted = new Set(seatIds);
    const unknown = seatIds.findIndex((seatId) => !showtime.screen.seatsById.has(seatId));
    if (unknown !== -1) throw invalid(`seatIds.${String(unknown)}`, 'Not a seat of this showtime');
    const states = this.host.seatStates(showtime);
    const stateOf = (seat: MockSeat) => effectiveState(states.get(seat.id), this.now).status;
    const toBlock = showtime.screen.seats.filter(
      (s) => wanted.has(s.id) && stateOf(s) !== 'blocked',
    );
    const taken = toBlock.filter((seat) => stateOf(seat) !== 'available');
    if (taken.length) {
      throw new MockApiError('SEAT_UNAVAILABLE', 'Someone holds or booked these seats.', {
        seatIds: taken.map((seat) => seat.id),
      });
    }
    const toFree = showtime.screen.seats.filter(
      (s) => !wanted.has(s.id) && stateOf(s) === 'blocked',
    );
    this.host.setStates(showtime, toBlock, { status: 'blocked' });
    this.host.setStates(showtime, toFree, { status: 'available' });
    this.state.blocked[showtime.id] = [...wanted];
    if (toBlock.length || toFree.length) {
      this.audit(
        user,
        'showtime.seats_blocked',
        'showtime',
        showtime.id,
        showtime.cinema,
        filmTitle(showtime.film, 'en'),
        { screen: showtime.screen.name, startsAt: showtime.startsAt, seats: wanted.size },
      );
    }
    this.save();
    return this.showtimeDetail(showtime, locale);
  }

  /**
   * Inventory hook: the seats the cinema blocked replace the seeded ones, and a cancelled
   * showtime has sold nothing any more (every booking was refunded).
   */
  adjustSeats(showtime: MockShowtime, states: Map<string, SeatState>): void {
    if (this.state.cancelled[showtime.id]) {
      for (const [seatId, state] of states) if (state.status === 'booked') states.delete(seatId);
    }
    const blocked = this.state.blocked[showtime.id];
    if (!blocked) return;
    for (const [seatId, state] of states) if (state.status === 'blocked') states.delete(seatId);
    for (const seatId of blocked) {
      const current = states.get(seatId);
      if (!current || current.status === 'held') states.set(seatId, { status: 'blocked' });
    }
  }

  /* ---------- Bookings ---------- */

  private bookingStatus(booking: StoredBooking): AdminBookingStatus {
    if (booking.status === 'cancelled') return 'cancelled';
    return booking.checkedInAt ? 'checked_in' : 'confirmed';
  }

  private bookingSummary(booking: StoredBooking, locale: Locale): AdminBookingSummary {
    const customer = this.host.accounts.byId(booking.userId);
    const cinema = this.bookingCinema(booking);
    const film = this.catalogue.filmBySlug.get(booking.film);
    const screen = cinema?.screens.find((s) => s.name === booking.screen);
    return {
      id: booking.id,
      reference: booking.reference,
      customer: {
        name: customer && !customer.deleted ? fullName(customer) : '—',
        email: customer && !customer.deleted ? customer.email : '—',
      },
      film: { id: film?.id ?? booking.film, title: film ? filmTitle(film, locale) : booking.film },
      cinema: { id: cinema?.id ?? booking.cinema, name: cinema?.demo.name ?? booking.cinema },
      screen: {
        id: screen?.id ?? deterministicUuid(`screen|${booking.cinema}|${booking.screen}`),
        name: booking.screen,
      },
      showtimeId: booking.showtimeId,
      startsAt: booking.startsAt,
      format: booking.format,
      peopleCount: peopleCount(booking.seats),
      totalTnd: booking.totalTnd,
      status: this.bookingStatus(booking),
      cancelReason: booking.cancelReason,
    };
  }

  private canStaffCancel(booking: StoredBooking): boolean {
    return (
      booking.status === 'confirmed' &&
      !booking.checkedInAt &&
      Date.parse(booking.startsAt) > this.now
    );
  }

  private bookingView(booking: StoredBooking, locale: Locale): AdminBooking {
    const cancelledBy =
      booking.cancelReason === 'customer'
        ? this.nameOf(booking.userId)
        : this.nameOf(booking.cancelledBy);
    return {
      ...this.bookingSummary(booking, locale),
      seats: booking.seats.map((seat) => ({ ...seat })),
      createdAt: booking.createdAt,
      payment: {
        brand: booking.card?.brand ?? 'visa',
        last4: booking.card?.last4 ?? '4242',
        paidAt: booking.createdAt,
        refundedAt: booking.refundTnd !== null ? booking.cancelledAt : null,
      },
      checkedInAt: booking.checkedInAt,
      checkedInBy: this.nameOf(booking.checkedInBy),
      cancelledAt: booking.cancelledAt,
      cancelledBy,
      refundTnd: booking.refundTnd,
      canCancel: this.canStaffCancel(booking),
    };
  }

  bookings(user: StoredUser, query: z.infer<typeof adminBookingListQuerySchema>, locale: Locale) {
    this.require(user, PLANNERS);
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.demo.slug));
    const items = this.host
      .customers()
      .bookings.filter(
        (b) =>
          cinemas.has(b.cinema) &&
          (query.reference === undefined || b.reference.startsWith(query.reference)) &&
          (query.showtimeId === undefined || b.showtimeId === query.showtimeId) &&
          (query.date === undefined || tunisDate(b.startsAt) === query.date) &&
          (query.status === undefined || this.bookingStatus(b) === query.status) &&
          (query.email === undefined ||
            (this.host.accounts.byId(b.userId)?.email ?? '').includes(query.email)),
      )
      .sort(
        (a, b) => b.startsAt.localeCompare(a.startsAt) || a.reference.localeCompare(b.reference),
      )
      .map((b) => this.bookingSummary(b, locale));
    return paged(items, query.page, query.pageSize);
  }

  booking(user: StoredUser, id: string, locale: Locale): AdminBooking {
    this.require(user, PLANNERS);
    return this.bookingView(this.bookingFor(user, id), locale);
  }

  /** Cancels and refunds a saved booking, frees its seats and emails the customer (docs/04 §10). */
  private cancelStored(
    booking: StoredBooking,
    reason: 'admin' | 'showtime_cancelled',
    actor: StoredUser,
    at: string,
  ): void {
    booking.status = 'cancelled';
    booking.cancelledAt = at;
    booking.cancelReason = reason;
    booking.refundTnd = booking.totalTnd;
    booking.cancelledBy = actor.id;
    const showtime = this.catalogue.showtimeById.get(booking.showtimeId);
    if (showtime) {
      this.host.setStates(
        showtime,
        booking.seats.flatMap((seat) => showtime.screen.seatsById.get(seat.id) ?? []),
        { status: 'available' },
      );
    }
    const customer = this.host.accounts.byId(booking.userId);
    if (customer && !customer.deleted) this.host.accounts.sendEmail(customer, 'cancellation');
  }

  cancelBooking(user: StoredUser, id: string, locale: Locale): AdminBooking {
    this.require(user, PLANNERS);
    const booking = this.bookingFor(user, id);
    if (!this.canStaffCancel(booking)) {
      throw new MockApiError('CANCELLATION_CLOSED', 'This booking can’t be cancelled any more.');
    }
    this.cancelStored(booking, 'admin', user, new Date(this.now).toISOString());
    this.audit(
      user,
      'booking.cancelled',
      'booking',
      booking.id,
      this.bookingCinema(booking) ?? null,
      booking.reference,
      {
        refundTnd: booking.totalTnd,
      },
    );
    this.host.saveCustomers();
    this.save();
    return this.bookingView(booking, locale);
  }

  /* ---------- Screening feedback ---------- */

  private feedbackId(booking: StoredBooking): string {
    return deterministicUuid(`feedback|${booking.id}`);
  }

  private feedbackView(booking: StoredBooking, locale: Locale): AdminFeedback {
    const feedback = booking.feedback;
    if (!feedback) throw notFound('This feedback');
    const summary = this.bookingSummary(booking, locale);
    return {
      id: this.feedbackId(booking),
      score: feedback.score,
      reasons: [...feedback.reasons],
      comment: feedback.comment,
      status: feedback.status ?? 'new',
      managerNote: feedback.managerNote ?? null,
      handledBy: this.nameOf(feedback.handledBy),
      handledAt: feedback.handledAt ?? null,
      createdAt: feedback.createdAt,
      booking: { id: booking.id, reference: booking.reference },
      customerName: this.shortName(booking.userId),
      cinema: summary.cinema,
      screen: summary.screen,
      film: summary.film,
      startsAt: booking.startsAt,
      format: booking.format,
    };
  }

  /** "Yasmine T.": the first name and the initial, as the inbox shows customers. */
  private shortName(userId: string): string {
    const customer = this.host.accounts.byId(userId);
    if (!customer || customer.deleted) return '—';
    return `${customer.firstName} ${customer.lastName.charAt(0)}.`;
  }

  feedback(
    user: StoredUser,
    query: {
      cinemaId?: string;
      screenId?: string;
      reason?: AdminFeedback['reasons'][number];
      from?: string;
      to?: string;
      status?: FeedbackStatus;
      page: number;
      pageSize: number;
    },
    locale: Locale,
  ) {
    this.require(user, PLANNERS);
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.demo.slug));
    const matching = this.host
      .customers()
      .bookings.filter((b) => b.feedback && cinemas.has(b.cinema))
      .map((b) => this.feedbackView(b, locale))
      .filter(
        (f) =>
          (query.screenId === undefined || f.screen.id === query.screenId) &&
          (query.reason === undefined || f.reasons.includes(query.reason)) &&
          (query.from === undefined || tunisDate(f.createdAt) >= query.from) &&
          (query.to === undefined || tunisDate(f.createdAt) <= query.to),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const count = (status: FeedbackStatus) => matching.filter((f) => f.status === status).length;
    return {
      ...paged(
        matching.filter((f) => query.status === undefined || f.status === query.status),
        query.page,
        query.pageSize,
      ),
      counts: {
        new: count('new'),
        acknowledged: count('acknowledged'),
        resolved: count('resolved'),
        all: matching.length,
      },
    };
  }

  updateFeedback(
    user: StoredUser,
    id: string,
    body: { status?: FeedbackStatus; managerNote?: string },
    locale: Locale,
  ): AdminFeedback {
    this.require(user, PLANNERS);
    const booking = this.host
      .customers()
      .bookings.find((b) => b.feedback && this.feedbackId(b) === id);
    const cinema = booking && this.bookingCinema(booking);
    if (!booking?.feedback || !cinema || !this.inScope(user, cinema.id)) {
      throw notFound('This feedback');
    }
    const feedback = booking.feedback;
    const before = { status: feedback.status ?? 'new', note: feedback.managerNote ?? null };
    if (body.status !== undefined) feedback.status = body.status;
    if (body.managerNote !== undefined) feedback.managerNote = body.managerNote || null;
    feedback.handledBy = user.id;
    feedback.handledAt = new Date(this.now).toISOString();
    const after = { status: feedback.status ?? 'new', note: feedback.managerNote ?? null };
    const changes = changesOf(before, after, ['status', 'note']);
    if (changes.length) {
      this.audit(user, 'feedback.updated', 'feedback', id, cinema, booking.reference, {}, changes);
    }
    this.host.saveCustomers();
    this.save();
    return this.feedbackView(booking, locale);
  }

  /* ---------- Staff ---------- */

  private staffView(member: StoredUser): StaffMember {
    const cinema = member.cinemaId ? this.cinemaById(member.cinemaId) : undefined;
    const invitation = this.host.accounts.invitationOf(member);
    const status = member.disabledAt ? 'disabled' : member.passwordHash ? 'active' : 'invited';
    const sentAt = invitation?.createdAt ?? invitation?.expiresAt ?? this.now;
    const lastCheckIn = this.host
      .customers()
      .bookings.flatMap((b) =>
        b.checkedInBy === member.id && b.checkedInAt ? [b.checkedInAt] : [],
      )
      .sort()
      .at(-1);
    return {
      id: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      email: member.email,
      role: member.role as StaffRole,
      cinema: { id: cinema?.id ?? member.cinemaId ?? '', name: cinema?.demo.name ?? '' },
      status,
      lastCheckInAt: lastCheckIn ?? null,
      invitation:
        status === 'invited' && invitation
          ? {
              sentAt: new Date(sentAt).toISOString(),
              expiresAt: new Date(invitation.expiresAt).toISOString(),
              expired: invitation.used || invitation.expiresAt <= this.now,
            }
          : null,
    };
  }

  /** Staff the user manages: managers and door staff for a super admin, door staff for a manager. */
  private manages(user: StoredUser, member: StoredUser): boolean {
    if (member.deleted || !member.cinemaId) return false;
    if (user.role === 'super_admin') {
      return member.role === 'cinema_manager' || member.role === 'door_staff';
    }
    return member.role === 'door_staff' && member.cinemaId === user.cinemaId;
  }

  private memberFor(user: StoredUser, id: string): StoredUser {
    const member = this.host.accounts.byId(id);
    if (!member || !this.manages(user, member)) throw notFound('This staff member');
    return member;
  }

  staffList(user: StoredUser, query: { cinemaId?: string; role?: StaffRole }) {
    this.require(user, PLANNERS);
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.id));
    const rank = (role?: UserRole) => (role === 'cinema_manager' ? 0 : 1);
    const users = this.host
      .customers()
      .users.filter(
        (member) =>
          this.manages(user, member) &&
          cinemas.has(member.cinemaId ?? '') &&
          (query.role === undefined || member.role === query.role),
      )
      .map((member) => ({ member, view: this.staffView(member) }))
      .sort(
        (a, b) =>
          a.view.cinema.name.localeCompare(b.view.cinema.name) ||
          rank(a.member.role) - rank(b.member.role) ||
          a.member.lastName.localeCompare(b.member.lastName),
      )
      .map(({ view }) => view);
    return { users };
  }

  invite(user: StoredUser, body: InviteStaffBody): StaffMember {
    this.require(user, PLANNERS);
    const cinema = this.cinemaFor(user, body.cinemaId);
    if (user.role !== 'super_admin' && body.role !== 'door_staff') {
      throw new MockApiError('FORBIDDEN', 'Managers invite door staff only.');
    }
    const member = this.host.accounts.createStaff({
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      role: body.role,
      cinemaId: cinema.id,
      language: body.language,
    });
    this.host.accounts.invite(member);
    this.audit(user, 'staff.invited', 'staff', member.id, cinema, fullName(member), {
      role: body.role,
    });
    this.save();
    return this.staffView(member);
  }

  setDisabled(user: StoredUser, id: string, disabled: boolean): StaffMember {
    this.require(user, PLANNERS);
    const member = this.memberFor(user, id);
    if (Boolean(member.disabledAt) !== disabled) {
      this.host.accounts.setDisabled(member, disabled);
      const cinema = member.cinemaId ? (this.cinemaById(member.cinemaId) ?? null) : null;
      this.audit(
        user,
        disabled ? 'staff.disabled' : 'staff.enabled',
        'staff',
        member.id,
        cinema,
        fullName(member),
      );
      this.save();
    }
    return this.staffView(member);
  }

  resendInvitation(user: StoredUser, id: string): StaffMember {
    this.require(user, PLANNERS);
    const member = this.memberFor(user, id);
    this.host.accounts.invite(member);
    const cinema = member.cinemaId ? (this.cinemaById(member.cinemaId) ?? null) : null;
    this.audit(user, 'staff.invitation_resent', 'staff', member.id, cinema, fullName(member));
    this.save();
    return this.staffView(member);
  }

  /* ---------- Reports (docs/01 §5.11) ---------- */

  private reportLines(
    user: StoredUser,
    query: { from: string; to: string; cinemaId?: string; filmId?: string },
    locale: Locale,
  ): ReportLine[] {
    this.require(user, PLANNERS);
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.id));
    if (query.filmId !== undefined) this.filmFor(query.filmId);
    return this.allShowtimes()
      .filter(
        (s) =>
          s.status === 'scheduled' &&
          s.date >= query.from &&
          s.date <= query.to &&
          cinemas.has(s.cinema.id) &&
          (query.filmId === undefined || s.film.id === query.filmId) &&
          s.screen.layout.capacity > 0,
      )
      .map((s): ReportLine => {
        const { booked, revenue } = this.people(s);
        return {
          showtimeId: s.id,
          date: s.date,
          startsAt: s.startsAt,
          film: { id: s.film.id, title: filmTitle(s.film, locale) },
          cinema: { id: s.cinema.id, name: s.cinema.demo.name },
          screen: { id: s.screen.id, name: s.screen.name },
          format: s.format,
          booked,
          capacity: s.screen.layout.capacity,
          revenueTnd: revenue,
          bookings: this.bookingCount(s, booked),
        };
      });
  }

  private refunded(
    user: StoredUser,
    query: { from: string; to: string; cinemaId?: string; filmId?: string },
  ) {
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.demo.slug));
    const film = query.filmId === undefined ? undefined : this.filmFor(query.filmId);
    const refunds = this.host.customers().bookings.filter((b) => {
      const date = tunisDate(b.startsAt);
      return (
        b.status === 'cancelled' &&
        b.refundTnd !== null &&
        cinemas.has(b.cinema) &&
        date >= query.from &&
        date <= query.to &&
        (film === undefined || b.film === film.demo.slug)
      );
    });
    return {
      bookings: refunds.length,
      totalTnd: refunds.reduce((sum, b) => sum + (b.refundTnd ?? 0), 0),
    };
  }

  revenue(user: StoredUser, query: ReportQueryValue, locale: Locale) {
    return revenueReport(this.reportLines(user, query, locale), this.refunded(user, query));
  }

  revenueCsv(user: StoredUser, query: ReportQueryValue, locale: Locale): string {
    return revenueCsv(this.reportLines(user, query, locale));
  }

  occupancy(user: StoredUser, query: ReportQueryValue, locale: Locale) {
    return occupancyReport(this.reportLines(user, query, locale));
  }

  occupancyCsv(user: StoredUser, query: ReportQueryValue, locale: Locale): string {
    return occupancyCsv(this.reportLines(user, query, locale));
  }

  popular(user: StoredUser, query: ReportQueryValue, locale: Locale) {
    return popularReport(this.reportLines(user, query, locale));
  }

  popularCsv(user: StoredUser, query: ReportQueryValue, locale: Locale): string {
    return popularCsv(this.popular(user, query, locale));
  }

  private feedbackItems(user: StoredUser, query: ReportQueryValue, locale: Locale) {
    this.require(user, PLANNERS);
    const cinemas = new Set(this.cinemasFor(user, query.cinemaId).map((c) => c.demo.slug));
    const film = query.filmId === undefined ? undefined : this.filmFor(query.filmId);
    return this.host
      .customers()
      .bookings.filter((b) => {
        const date = tunisDate(b.startsAt);
        return (
          b.feedback &&
          cinemas.has(b.cinema) &&
          date >= query.from &&
          date <= query.to &&
          (film === undefined || b.film === film.demo.slug)
        );
      })
      .map((b): ReportFeedback => {
        const summary = this.bookingSummary(b, locale);
        return {
          cinema: summary.cinema,
          screen: summary.screen,
          score: b.feedback?.score ?? 0,
          reasons: b.feedback?.reasons ?? [],
        };
      });
  }

  feedbackReport(user: StoredUser, query: ReportQueryValue, locale: Locale) {
    return feedbackReport(this.feedbackItems(user, query, locale));
  }

  feedbackCsv(user: StoredUser, query: ReportQueryValue, locale: Locale): string {
    return feedbackCsv(this.feedbackReport(user, query, locale));
  }

  /* ---------- Door check-in (docs/04 §11) ---------- */

  private checkinBooking(booking: StoredBooking, locale: Locale): CheckinBooking {
    const film = this.catalogue.filmBySlug.get(booking.film);
    return {
      id: booking.id,
      reference: booking.reference,
      film: { title: film ? filmTitle(film, locale) : booking.film },
      screen: { name: booking.screen },
      startsAt: booking.startsAt,
      seats: booking.seats.map((seat) => ({ row: seat.row, number: seat.number, type: seat.type })),
      peopleCount: peopleCount(booking.seats),
    };
  }

  /** Why a booking can't be checked in now, or null when it can. */
  private refusal(
    booking: StoredBooking,
    locale: Locale,
  ): Exclude<ScanResult, { result: 'valid' | 'wrong_cinema' | 'unknown' }> | null {
    const view = this.checkinBooking(booking, locale);
    if (booking.status === 'cancelled') {
      return {
        result: 'cancelled',
        booking: view,
        cancelledAt: booking.cancelledAt ?? booking.createdAt,
        cancelReason: booking.cancelReason ?? 'admin',
      };
    }
    if (booking.checkedInAt) {
      return {
        result: 'already_used',
        booking: view,
        checkedInAt: booking.checkedInAt,
        checkedInBy: this.nameOf(booking.checkedInBy),
      };
    }
    const start = Date.parse(booking.startsAt);
    const opensAt = start - CHECK_IN_OPENS_MINUTES_BEFORE * MINUTE;
    const closedAt = start + CHECK_IN_CLOSES_MINUTES_AFTER * MINUTE;
    if (this.now < opensAt) {
      return { result: 'too_early', booking: view, opensAt: new Date(opensAt).toISOString() };
    }
    if (this.now > closedAt) {
      return { result: 'too_late', booking: view, closedAt: new Date(closedAt).toISOString() };
    }
    return null;
  }

  private checkIn(user: StoredUser, booking: StoredBooking, locale: Locale): ScanResult {
    const refusal = this.refusal(booking, locale);
    if (refusal) return refusal;
    booking.checkedInAt = new Date(this.now).toISOString();
    booking.checkedInBy = user.id;
    this.host.saveCustomers();
    return {
      result: 'valid',
      booking: this.checkinBooking(booking, locale),
      checkedInAt: booking.checkedInAt,
    };
  }

  scan(user: StoredUser, code: string, locale: Locale): ScanResult {
    this.staff(user);
    const booking = this.host.customers().bookings.find((b) => b.ticketCode === code.trim());
    const cinema = booking && this.bookingCinema(booking);
    if (!booking || !cinema) return { result: 'unknown' };
    if (!this.inScope(user, cinema.id)) {
      return {
        result: 'wrong_cinema',
        reference: booking.reference,
        cinema: { name: cinema.demo.name },
      };
    }
    return this.checkIn(user, booking, locale);
  }

  lookup(user: StoredUser, reference: string, locale: Locale): LookupOutcome {
    this.staff(user);
    const found = this.host.customers().bookings.find((b) => b.reference === reference);
    const booking = found && this.bookingFor(user, found.id);
    if (!booking) throw notFound('This booking');
    return (
      this.refusal(booking, locale) ?? {
        result: 'ready',
        booking: this.checkinBooking(booking, locale),
      }
    );
  }

  checkInById(user: StoredUser, id: string, locale: Locale): ScanResult {
    this.staff(user);
    return this.checkIn(user, this.bookingFor(user, id), locale);
  }

  /**
   * Dev control for the scanner: a ticket code that gives the asked result at a cinema (Pathé
   * Azur City by default), making a booking for a demo customer when needed. Null when the
   * programme has no showtime that fits right now (no show opens for check-in at this hour).
   */
  sampleTicket(
    kind: SampleTicket,
    cinemaSlug = 'pathe-azur-city',
  ): { code: string; reference: string } | null {
    if (kind === 'unknown') return { code: crypto.randomUUID().replaceAll('-', ''), reference: '' };
    const home = this.catalogue.cinemaBySlug.get(cinemaSlug);
    if (!home) return null;
    const now = this.now;
    const inWindow = (s: MockShowtime) =>
      s.startsAtMs - CHECK_IN_OPENS_MINUTES_BEFORE * MINUTE <= now &&
      now <= s.startsAtMs + CHECK_IN_CLOSES_MINUTES_AFTER * MINUTE;
    const all = this.allShowtimes().filter((s) => s.status === 'scheduled');
    const at = (cinema: MockCinema) => all.filter((s) => s.cinema === cinema);
    const other = this.catalogue.cinemas.find((c) => c !== home && c.isActive);
    const pick: Record<Exclude<SampleTicket, 'unknown'>, MockShowtime | undefined> = {
      valid: at(home).find(inWindow),
      already_used: at(home).find(inWindow),
      cancelled: at(home).find((s) => s.startsAtMs > now),
      wrong_cinema: other ? at(other).find((s) => inWindow(s) || s.startsAtMs > now) : undefined,
      too_early: at(home).find((s) => s.startsAtMs - CHECK_IN_OPENS_MINUTES_BEFORE * MINUTE > now),
      too_late: at(home).findLast(
        (s) => s.startsAtMs + CHECK_IN_CLOSES_MINUTES_AFTER * MINUTE < now,
      ),
    };
    const showtime = pick[kind];
    const customer = this.host
      .customers()
      .users.find((u) => (u.role ?? 'customer') === 'customer' && !u.deleted);
    if (!showtime || !customer) return null;
    const booking = this.sampleBooking(showtime, customer);
    if (!booking) return null;
    if (kind === 'already_used') {
      const doorman = this.host
        .customers()
        .users.find((u) => u.role === 'door_staff' && u.cinemaId === home.id && !u.disabledAt);
      booking.checkedInAt = new Date(now - 4 * MINUTE).toISOString();
      booking.checkedInBy = doorman?.id ?? null;
    }
    if (kind === 'cancelled') {
      booking.status = 'cancelled';
      booking.cancelledAt = new Date(now - 2 * HOUR).toISOString();
      booking.cancelReason = 'customer';
      booking.refundTnd = booking.totalTnd;
    }
    this.host.saveCustomers();
    return { code: booking.ticketCode, reference: booking.reference };
  }

  private sampleBooking(showtime: MockShowtime, customer: StoredUser): StoredBooking | null {
    const states = this.host.seatStates(showtime);
    const free = showtime.screen.seats.filter(
      (seat) =>
        seat.type === 'standard' &&
        effectiveState(states.get(seat.id), this.now).status === 'available',
    );
    const seats = free.slice(Math.max(0, Math.floor(free.length / 2) - 1)).slice(0, 2);
    if (!seats.length) return null;
    const priced = seats.map((seat) => ({
      id: seat.id,
      row: seat.row,
      number: seat.number,
      type: seat.type,
      capacity: seat.capacity,
      priceTnd: this.safePrice(showtime, seat.type),
    }));
    const taken = new Set(this.host.customers().bookings.map((b) => b.reference));
    const reference = newReference((ref) => taken.has(ref));
    const booking: StoredBooking = {
      id: crypto.randomUUID(),
      userId: customer.id,
      reference,
      ticketCode: newTicketCode(),
      createdAt: new Date(Math.min(this.now, showtime.startsAtMs) - DAY).toISOString(),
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
      totalTnd: priced.reduce((sum, seat) => sum + seat.priceTnd, 0),
      status: 'confirmed',
      checkedInAt: null,
      cancelledAt: null,
      cancelReason: null,
      refundTnd: null,
      feedback: null,
      idempotencyKey: null,
      checkoutId: null,
    };
    this.host.customers().bookings.push(booking);
    this.host.setStates(showtime, seats, { status: 'booked' });
    return booking;
  }

  /* ---------- Saved state ---------- */

  /** A new browser starts with the history the demo staff left in the audit log. */
  private initialState(): AdminState {
    const state = emptyAdminState();
    const users = this.host.customers().users;
    const byEmailKey = (key: string) =>
      users.find((u) => u.id === deterministicUuid(`staff|${key}`));
    const ines = byEmailKey('ines');
    const azur = this.catalogue.cinemaBySlug.get('pathe-azur-city');
    if (!ines || !azur) return state;
    const entries: [StoredUser | undefined, AuditAction, string, number][] = [
      [byEmailKey('aziz'), 'staff.invited', 'staff', -6 * DAY + 30 * MINUTE],
      [byEmailKey('firas'), 'staff.disabled', 'staff', -2 * DAY + 2 * MINUTE],
      [byEmailKey('rim'), 'staff.invited', 'staff', -DAY + 75 * MINUTE],
    ];
    const morning = tunisLocalToUtc(this.catalogue.today, 9 * 60).getTime();
    let id = 0;
    for (const [member, action, , offset] of entries) {
      if (!member) continue;
      state.audit.push({
        id: ++id,
        createdAt: new Date(morning + offset).toISOString(),
        actor: { id: ines.id, name: fullName(ines), role: 'cinema_manager' },
        action,
        entityType: 'staff',
        entityId: member.id,
        cinema: { id: azur.id, name: azur.demo.name },
        subject: fullName(member),
        details: action === 'staff.invited' ? { role: 'door_staff' } : {},
        changes: [],
      });
    }
    return state;
  }

  /** Applies the saved back-office changes to the freshly built demo catalogue. */
  private applyState(): void {
    const { catalogue, state } = this;
    for (const stored of Object.values(state.cinemas)) {
      try {
        const existing = this.cinemaById(stored.id);
        if (existing) this.applyCinemaInput(existing, stored);
        else if (stored.created) this.newCinema(stored.id, stored.slug, stored);
      } catch {
        // A city that no longer exists: keep the demo cinema as it was.
      }
    }
    for (const [cinemaId, prices] of Object.entries(state.prices)) {
      const cinema = this.cinemaById(cinemaId);
      if (cinema) cinema.prices = prices.map((p) => ({ ...p }));
    }
    for (const stored of Object.values(state.screens)) {
      const cinema = this.cinemaById(stored.cinemaId);
      if (!cinema) continue;
      const existing = cinema.screens.find((s) => s.id === stored.id);
      if (existing) {
        existing.name = stored.name;
        existing.formats = [...stored.formats];
        existing.isActive = stored.isActive;
      } else if (stored.created) {
        const screen = this.emptyScreen(stored.id, cinema.id, stored);
        cinema.screens.push(screen);
        this.versions.set(screen.id, [screen]);
      }
    }
    for (const layout of [...state.layouts].sort((a, b) => a.version - b.version)) {
      const cinema = catalogue.cinemas.find((c) => c.screens.some((s) => s.id === layout.screenId));
      const current = cinema?.screens.find((s) => s.id === layout.screenId);
      if (cinema && current && current.layoutVersion < layout.version) {
        this.installLayout(cinema, current, layout);
      }
    }
    for (const cinema of catalogue.cinemas) cinema.formats = cinemaFormats(cinema.screens);

    for (const stored of Object.values(state.films)) {
      const existing = catalogue.films.find((f) => f.id === stored.id);
      if (existing) this.applyFilmInput(existing, stored.input);
      else if (stored.created) {
        this.newFilm(
          stored.id,
          stored.slug,
          stored.input,
          stored.source,
          stored.tmdbId,
          stored.importedAt,
        );
      }
    }

    const historyStart = catalogue.past[0]?.date ?? catalogue.today;
    for (const stored of state.showtimes) {
      const film = catalogue.films.find((f) => f.id === stored.filmId);
      const screen = this.versions
        .get(stored.screenId)
        ?.find((v) => v.layoutVersion === stored.layoutVersion);
      const cinema = screen && this.cinemaById(screen.cinemaId);
      if (!film || !screen || !cinema) continue;
      const showtime = this.buildShowtime(
        stored.id,
        { film, screen, cinema },
        Date.parse(stored.startsAt),
        stored,
      );
      if (showtime.date >= catalogue.today) addShowtime(catalogue, showtime);
      else if (showtime.date >= historyStart) {
        const index = catalogue.past.findIndex((s) => s.startsAtMs > showtime.startsAtMs);
        if (index === -1) catalogue.past.push(showtime);
        else catalogue.past.splice(index, 0, showtime);
        catalogue.showtimeById.set(showtime.id, showtime);
      }
    }
    for (const id of Object.keys(state.cancelled)) {
      const showtime = catalogue.showtimeById.get(id);
      if (showtime) showtime.status = 'cancelled';
    }
  }
}

/** A report query after validation. */
export interface ReportQueryValue {
  from: string;
  to: string;
  cinemaId?: string;
  filmId?: string;
}
