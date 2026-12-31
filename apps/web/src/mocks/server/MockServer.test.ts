import type { SeatsChangedEvent } from '@smart-cinema/shared';
import { beforeEach, describe, expect, it } from 'vitest';

import { MockRealtimeHub } from '../realtime/hub';
import { MockApiError } from './errors';
import { MockServer } from './MockServer';

/** Wednesday 13 January 2027, 10:00 in Tunis. */
const START = Date.parse('2027-01-13T09:00:00Z');

function setup(options: { visitors?: boolean } = {}) {
  let now = START;
  const hub = new MockRealtimeHub();
  const events: SeatsChangedEvent[] = [];
  const expired: string[] = [];
  hub.subscribeSeats((event) => events.push(event));
  hub.subscribeExpiry((event) => expired.push(event.checkoutId));
  let seed = 1;
  const server = new MockServer({
    now: () => now,
    random: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
    hub,
    visitors: options.visitors ?? false,
  });
  return {
    server,
    hub,
    events,
    expired,
    advance: (ms: number) => {
      now += ms;
    },
    at: (ms: number) => {
      now = ms;
    },
  };
}

function errorCode(work: () => unknown): string | undefined {
  try {
    work();
  } catch (error) {
    if (error instanceof MockApiError) return error.code;
    throw error;
  }
  return undefined;
}

describe('catalogue', () => {
  const { server } = setup();

  it('lists the 6 cinemas with their city in the request language', () => {
    const cinemas = server.cinemas('ar');
    expect(cinemas).toHaveLength(6);
    const azur = cinemas.find((c) => c.slug === 'pathe-azur-city');
    expect(azur?.city).toEqual({ slug: 'ben-arous', name: 'بن عروس' });
    expect(azur?.formats).toEqual(['2D', '3D', 'IMAX', '4DX']);
  });

  it('lists now-showing films newest first and coming-soon films soonest first', () => {
    const now = server.films({ status: 'now_showing' }, 'en');
    expect(now[0]?.slug).toBe('dune-part-two-2024');
    expect(now.every((f) => f.status === 'now_showing')).toBe(true);
    const soon = server.films({ status: 'coming_soon' }, 'en');
    expect(soon.map((f) => f.releaseDate)).toEqual(soon.map((f) => f.releaseDate).sort());
    expect(soon.every((f) => f.formats.length === 0)).toBe(true);
  });

  it('searches titles, directors and cast, ignoring accents and case', () => {
    const nolan = server.films({ status: 'now_showing', q: 'NOLAN' }, 'en').map((f) => f.slug);
    expect(nolan).toContain('oppenheimer-2023');
    const chalamet = server
      .films({ status: 'now_showing', q: 'timothee' }, 'en')
      .map((f) => f.slug);
    expect(chalamet).toEqual(['dune-part-two-2024']);
  });

  it('keeps films with one showtime matching every showtime filter at once', () => {
    const imax = server.films({ status: 'now_showing', format: ['IMAX'] }, 'en');
    expect(imax.length).toBeGreaterThan(0);
    expect(imax.every((f) => f.formats.includes('IMAX'))).toBe(true);
    const carthageImax = server.films(
      { status: 'now_showing', city: 'carthage', format: ['IMAX'] },
      'en',
    );
    expect(carthageImax).toEqual([]);
    expect(server.films({ status: 'coming_soon', format: ['2D'] }, 'en')).toEqual([]);
  });

  it('gives a film’s showtimes for one day, grouped by cinema, in time order', () => {
    const result = server.filmShowtimes('dune-part-two-2024', {}, 'fr');
    expect(result.dates.length).toBeGreaterThan(5);
    expect(result.date).toBe(result.dates[0]);
    for (const group of result.cinemas) {
      const starts = group.showtimes.map((s) => s.startsAt);
      expect(starts).toEqual([...starts].sort());
    }
    const date = result.dates[3] ?? '';
    expect(server.filmShowtimes('dune-part-two-2024', { date }, 'fr').date).toBe(date);
    expect(errorCode(() => server.filmShowtimes('no-such-film', {}, 'fr'))).toBe('NOT_FOUND');
  });

  it('gives a cinema’s schedule grouped by film', () => {
    const result = server.cinemaShowtimes('le-colisee', {}, 'de');
    expect(result.films.length).toBeGreaterThan(0);
    expect(result.films.every((group) => group.showtimes.length > 0)).toBe(true);
  });

  it('answers popular films for guests, at their cinema when given', () => {
    const chain = server.recommendations({ limit: 8 }, 'en');
    expect(chain.personal).toBe(false);
    expect(chain.items).toHaveLength(8);
    expect(chain.items[0]?.reason).toEqual({ kind: 'popular', cinema: null });
    const local = server.recommendations({ limit: 5, cinema: 'cine-madart' }, 'en');
    expect(local.items[0]?.reason).toEqual({ kind: 'popular', cinema: 'Ciné Madart' });
  });
});

describe('seat holds (docs/04)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  /** An upcoming showtime with its free seats, front to back. */
  function showtimeWithFreeSeats(minimum = 12) {
    for (const showtime of t.server.catalogue.showtimes) {
      if (showtime.startsAtMs <= START + 3_600_000) continue;
      const map = t.server.seatMap(showtime.id);
      const free = map.seats.filter((s) => s.status === 'available' && s.type === 'standard');
      const couple = map.seats.find((s) => s.status === 'available' && s.type === 'couple');
      if (free.length >= minimum && couple) return { showtime, free, couple, map };
    }
    throw new Error('No showtime with free seats');
  }

  it('holds the first seats for 8 minutes and shows them as mine', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    const ids = free.slice(0, 2).map((s) => s.id);
    const checkout = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: ids, replaceExisting: false },
      'fr',
    );
    expect(checkout.status).toBe('active');
    expect(Date.parse(checkout.expiresAt) - Date.parse(checkout.serverNow)).toBe(8 * 60_000);
    expect(checkout.peopleCount).toBe(2);
    const map = t.server.seatMap(showtime.id);
    expect(
      map.seats
        .filter((s) => s.status === 'mine')
        .map((s) => s.id)
        .sort(),
    ).toEqual([...ids].sort());
    expect(t.events.at(-1)?.changes).toEqual(ids.map((seatId) => ({ seatId, status: 'held' })));
  });

  it('never extends the timer when seats are added', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    const first = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: [free[0]?.id ?? ''], replaceExisting: false },
      'fr',
    );
    t.advance(90_000);
    const more = t.server.addSeats(first.id, [free[1]?.id ?? ''], 'fr');
    expect(more.expiresAt).toBe(first.expiresAt);
    expect(more.seats).toHaveLength(2);
  });

  it('refuses an 11th person, counting a couple seat as 2, and holds nothing', () => {
    const { showtime, free, couple } = showtimeWithFreeSeats();
    const nine = free.slice(0, 9).map((s) => s.id);
    expect(
      errorCode(() =>
        t.server.createCheckout(
          { showtimeId: showtime.id, seatIds: [...nine, couple.id], replaceExisting: false },
          'fr',
        ),
      ),
    ).toBe('SEAT_LIMIT_REACHED');
    expect(t.server.currentCheckout('fr')).toBeNull();
    const checkout = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: nine, replaceExisting: false },
      'fr',
    );
    expect(errorCode(() => t.server.addSeats(checkout.id, [couple.id], 'fr'))).toBe(
      'SEAT_LIMIT_REACHED',
    );
    expect(t.server.currentCheckout('fr')?.peopleCount).toBe(9);
  });

  it('is all or nothing when one seat is taken', () => {
    const { showtime, free, map } = showtimeWithFreeSeats();
    const booked = map.seats.find((s) => s.status === 'booked');
    if (!booked) throw new Error('No booked seat');
    expect(
      errorCode(() =>
        t.server.createCheckout(
          {
            showtimeId: showtime.id,
            seatIds: [free[0]?.id ?? '', booked.id],
            replaceExisting: false,
          },
          'fr',
        ),
      ),
    ).toBe('SEAT_UNAVAILABLE');
    expect(t.server.seatMap(showtime.id).seats.find((s) => s.id === free[0]?.id)?.status).toBe(
      'available',
    );
  });

  it('loses a race when someone takes the seat a moment earlier (S-08)', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    t.server.armLostRace();
    const seatId = free[0]?.id ?? '';
    let details: unknown;
    try {
      t.server.createCheckout(
        { showtimeId: showtime.id, seatIds: [seatId], replaceExisting: false },
        'fr',
      );
    } catch (error) {
      details = error instanceof MockApiError ? error.details : undefined;
    }
    expect(details).toEqual({ seatIds: [seatId] });
    expect(t.server.seatMap(showtime.id).seats.find((s) => s.id === seatId)?.status).toBe('held');
    // Only the next request loses.
    expect(
      t.server.createCheckout(
        { showtimeId: showtime.id, seatIds: [free[1]?.id ?? ''], replaceExisting: false },
        'fr',
      ).status,
    ).toBe('active');
  });

  it('keeps one checkout per visitor and replaces it only when asked (S-07)', () => {
    const a = showtimeWithFreeSeats();
    const first = t.server.createCheckout(
      { showtimeId: a.showtime.id, seatIds: [a.free[0]?.id ?? ''], replaceExisting: false },
      'fr',
    );
    const other = t.server.catalogue.showtimes.find(
      (s) => s.id !== a.showtime.id && s.startsAtMs > START + 3_600_000,
    );
    if (!other) throw new Error('No other showtime');
    const otherSeat = t.server.seatMap(other.id).seats.find((s) => s.status === 'available');
    const request = (replaceExisting: boolean) =>
      t.server.createCheckout(
        { showtimeId: other.id, seatIds: [otherSeat?.id ?? ''], replaceExisting },
        'fr',
      );
    expect(errorCode(() => request(false))).toBe('ACTIVE_CHECKOUT_EXISTS');
    const second = request(true);
    expect(second.showtime.id).toBe(other.id);
    expect(t.server.releaseCheckout(first.id, 'fr').status).toBe('released');
    expect(t.server.seatMap(a.showtime.id).seats.find((s) => s.id === a.free[0]?.id)?.status).toBe(
      'available',
    );
  });

  it('ends the checkout when its last seat is released; the next seat starts a new timer', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    const first = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: [free[0]?.id ?? ''], replaceExisting: false },
      'fr',
    );
    const after = t.server.removeSeat(first.id, free[0]?.id ?? '', 'fr');
    expect(after.status).toBe('released');
    expect(after.seats).toEqual([]);
    expect(errorCode(() => t.server.addSeats(first.id, [free[1]?.id ?? ''], 'fr'))).toBe(
      'HOLD_EXPIRED',
    );
    t.advance(60_000);
    const second = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: [free[1]?.id ?? ''], replaceExisting: false },
      'fr',
    );
    expect(Date.parse(second.expiresAt)).toBeGreaterThan(Date.parse(first.expiresAt));
  });

  it('expires the hold after 8 minutes, frees the seats and tells the visitor', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    const checkout = t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: [free[0]?.id ?? ''], replaceExisting: false },
      'fr',
    );
    t.advance(8 * 60_000 - 1000);
    t.server.tick();
    expect(t.server.currentCheckout('fr')?.id).toBe(checkout.id);
    t.advance(1000);
    t.server.tick();
    expect(t.expired).toEqual([checkout.id]);
    expect(t.server.currentCheckout('fr')).toBeNull();
    expect(t.server.seatMap(showtime.id).seats.find((s) => s.id === free[0]?.id)?.status).toBe(
      'available',
    );
    expect(errorCode(() => t.server.addSeats(checkout.id, [free[1]?.id ?? ''], 'fr'))).toBe(
      'HOLD_EXPIRED',
    );
  });

  it('closes sales when the showtime starts (BR-08)', () => {
    const { showtime, free } = showtimeWithFreeSeats();
    t.at(showtime.startsAtMs);
    expect(t.server.showtime(showtime.id, 'fr').salesOpen).toBe(false);
    expect(
      errorCode(() =>
        t.server.createCheckout(
          { showtimeId: showtime.id, seatIds: [free[0]?.id ?? ''], replaceExisting: false },
          'fr',
        ),
      ),
    ).toBe('SALES_CLOSED');
  });

  it('answers NOT_FOUND for seats of another showtime and unknown checkouts', () => {
    const a = showtimeWithFreeSeats();
    const other = t.server.catalogue.showtimes.find((s) => s.screen !== a.showtime.screen);
    const foreign = other?.screen.seats[0]?.id ?? '';
    expect(
      errorCode(() =>
        t.server.createCheckout(
          { showtimeId: a.showtime.id, seatIds: [foreign], replaceExisting: false },
          'fr',
        ),
      ),
    ).toBe('NOT_FOUND');
    expect(errorCode(() => t.server.releaseCheckout(crypto.randomUUID(), 'fr'))).toBe('NOT_FOUND');
  });
});

describe('other visitors', () => {
  it('change seats only on watched seat maps, never the visitor’s own seats', () => {
    const t = setup({ visitors: true });
    const showtime = t.server.catalogue.showtimes.find((s) => s.startsAtMs > START + 3_600_000);
    if (!showtime) throw new Error('No showtime');
    const mine = t.server.seatMap(showtime.id).seats.find((s) => s.status === 'available');
    t.server.createCheckout(
      { showtimeId: showtime.id, seatIds: [mine?.id ?? ''], replaceExisting: false },
      'fr',
    );
    t.events.length = 0;
    for (let i = 0; i < 20; i++) {
      t.advance(1000);
      t.server.tick();
    }
    expect(t.events.filter((e) => e.showtimeId === showtime.id)).toEqual([]);

    t.hub.joinRoom(showtime.id);
    for (let i = 0; i < 120; i++) {
      t.advance(1000);
      t.server.tick();
    }
    const changes = t.events.filter((e) => e.showtimeId === showtime.id).flatMap((e) => e.changes);
    expect(changes.length).toBeGreaterThan(5);
    expect(changes.some((c) => c.seatId === mine?.id)).toBe(false);
  });
});

describe('assistant', () => {
  it('counts the day’s messages and stops at 10', () => {
    const { server } = setup();
    expect(server.assistantStatus()).toEqual({ enabled: true, dailyLimit: 10, remaining: 10 });
    for (let i = 0; i < 10; i++) {
      const reply = server.chat({ messages: [{ role: 'user', content: 'Hello' }], locale: 'en' });
      expect(reply.remaining).toBe(9 - i);
    }
    expect(
      errorCode(() => server.chat({ messages: [{ role: 'user', content: 'Hi' }], locale: 'en' })),
    ).toBe('ASSISTANT_LIMIT_REACHED');
  });

  it('answers with showtime cards, then seat suggestions for the first one', () => {
    const { server } = setup();
    const first = server.chat({
      messages: [{ role: 'user', content: 'Quoi en IMAX ce week-end ?' }],
      locale: 'fr',
    });
    expect(first.cards.length).toBeGreaterThan(0);
    expect(first.cards.every((c) => c.type === 'showtime' && c.showtime.format === 'IMAX')).toBe(
      true,
    );
    const second = server.chat({
      messages: [
        { role: 'user', content: 'Quoi en IMAX ce week-end ?' },
        { role: 'assistant', content: first.reply },
        { role: 'user', content: 'Trouver 3 places au milieu' },
      ],
      locale: 'fr',
    });
    const card = second.cards[0];
    expect(card?.type).toBe('seats');
    if (card?.type !== 'seats' || first.cards[0]?.type !== 'showtime') return;
    expect(card.peopleCount).toBe(3);
    expect(card.showtime.id).toBe(first.cards[0].showtime.id);
    expect(second.reply).toContain(card.seats.map((s) => s.label).join(', '));
  });

  it('is hidden when the AI settings are empty', () => {
    const server = new MockServer({ now: () => START, assistant: false });
    expect(server.assistantStatus().enabled).toBe(false);
    expect(
      errorCode(() => server.chat({ messages: [{ role: 'user', content: 'Hi' }], locale: 'en' })),
    ).toBe('NOT_FOUND');
  });
});
