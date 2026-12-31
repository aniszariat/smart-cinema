/**
 * Seat inventory of each showtime (docs/04 §2–§3), made on first use. Each showtime starts with a
 * believable, repeatable occupancy: busier in the evening and in the coming days, popular seats
 * (centre, two thirds back) taken first, now and then a blocked seat and a few seats other visitors
 * are holding.
 */
import { createRandom } from '@smart-cinema/demo-data';

import type { MockShowtime } from './catalogue';

export type SeatState =
  | { status: 'available' }
  | { status: 'booked' }
  | { status: 'blocked' }
  /** `holder` is a checkout id, or OTHER_VISITOR for the simulated visitors. */
  | { status: 'held'; holder: string; expiresAt: number };

export const OTHER_VISITOR = 'other-visitor';

const AVAILABLE: SeatState = { status: 'available' };

/** A held seat whose hold has expired counts as available everywhere (docs/04 §3). */
export function effectiveState(state: SeatState | undefined, now: number): SeatState {
  if (!state) return AVAILABLE;
  if (state.status === 'held' && state.expiresAt <= now) return AVAILABLE;
  return state;
}

/** Share of the room booked before anyone opens the seat map. */
function startingOccupancy(showtime: MockShowtime, random: () => number): number {
  const r = random();
  const evening = showtime.localStart >= 19 * 60 ? 0.12 : 0;
  let share = r > 0.86 ? 0.87 + (r - 0.86) * 0.55 : 0.12 + r * 0.6 + evening;
  share = Math.min(share, 0.95);
  // Later days have sold fewer tickets so far; past days are final.
  return share * Math.max(0.35, 1 - Math.max(0, showtime.dayOffset) * 0.06);
}

/**
 * The state a showtime starts with: seeded sales for generated showtimes, nothing for one made in
 * the back office. Also used on past showtimes, for the reports.
 */
export function seedStates(showtime: MockShowtime, now: number): Map<string, SeatState> {
  const states = new Map<string, SeatState>();
  if (!showtime.seeded) return states;
  const random = createRandom(`${showtime.id}|seats`);
  const { seats, layout } = showtime.screen;
  const middle = layout.columns / 2;
  const lastRow = Math.max(layout.rows - 1, 1);

  const target = Math.round(layout.capacity * startingOccupancy(showtime, random));
  const byPopularity = seats
    .map((seat) => {
      const centre = seat.gridCol + seat.capacity / 2;
      const score =
        random() * 0.9 +
        (1 - Math.abs(centre - middle) / middle) * 0.45 +
        (1 - Math.abs(seat.gridRow / lastRow - 0.65)) * 0.35;
      return { seat, score };
    })
    .sort((a, b) => b.score - a.score);
  let people = 0;
  for (const { seat } of byPopularity) {
    if (people >= target) break;
    states.set(seat.id, { status: 'booked' });
    people += seat.capacity;
  }

  const freeStandard = () =>
    seats.filter((seat) => seat.type === 'standard' && !states.has(seat.id));
  const pick = <T>(list: T[]): T | undefined => list[Math.floor(random() * list.length)];

  if (random() < 0.4) {
    const seat = pick(freeStandard());
    if (seat) states.set(seat.id, { status: 'blocked' });
  }
  for (let i = 0; i < 2; i++) {
    const seat = pick(freeStandard());
    if (!seat) break;
    const expiresAt = now + (60 + Math.floor(random() * 120)) * 1000;
    states.set(seat.id, { status: 'held', holder: OTHER_VISITOR, expiresAt });
    const neighbour = seats.find(
      (s) => s.gridRow === seat.gridRow && s.gridCol === seat.gridCol + 1 && s.type === 'standard',
    );
    if (neighbour && !states.has(neighbour.id)) {
      states.set(neighbour.id, { status: 'held', holder: OTHER_VISITOR, expiresAt });
    }
  }
  return states;
}

export class SeatInventory {
  private readonly byShowtime = new Map<string, Map<string, SeatState>>();
  private readonly bookedSeats: (showtimeId: string) => Iterable<string>;
  private readonly adjust: (showtime: MockShowtime, states: Map<string, SeatState>) => void;

  /**
   * `bookedSeats`: the seats of the showtime's saved bookings, booked on top of the seeded state.
   * `adjust`: changes saved by the back office (blocked seats, a cancelled showtime), applied last.
   */
  constructor(
    bookedSeats: (showtimeId: string) => Iterable<string> = () => [],
    adjust: (showtime: MockShowtime, states: Map<string, SeatState>) => void = () => undefined,
  ) {
    this.bookedSeats = bookedSeats;
    this.adjust = adjust;
  }

  /** The showtime's seat states; seats missing from the map are available. */
  of(showtime: MockShowtime, now: number): Map<string, SeatState> {
    let states = this.byShowtime.get(showtime.id);
    if (!states) {
      states = seedStates(showtime, now);
      for (const seatId of this.bookedSeats(showtime.id)) states.set(seatId, { status: 'booked' });
      this.adjust(showtime, states);
      this.byShowtime.set(showtime.id, states);
    }
    return states;
  }

  /** Whether the showtime's state exists yet (it is made on first look). */
  has(showtimeId: string): boolean {
    return this.byShowtime.has(showtimeId);
  }

  /** Forgets every showtime's state; the next look seeds it again. */
  clear(): void {
    this.byShowtime.clear();
  }

  /** Showtimes whose inventory exists, for the expiry sweep. */
  entries(): IterableIterator<[string, Map<string, SeatState>]> {
    return this.byShowtime.entries();
  }

  /** People who can still get a seat. */
  freeCapacity(showtime: MockShowtime, now: number): number {
    const states = this.of(showtime, now);
    return showtime.screen.seats.reduce(
      (free, seat) =>
        effectiveState(states.get(seat.id), now).status === 'available'
          ? free + seat.capacity
          : free,
      0,
    );
  }
}
