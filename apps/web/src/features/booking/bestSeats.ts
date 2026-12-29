/**
 * "Best available" on the seat map (docs/05 §B8): the group of side-by-side seats from the shared
 * algorithm, and the requests that move the visitor's hold onto it.
 */
import {
  findBestSeats,
  MAX_PEOPLE_PER_BOOKING,
  peopleCount,
  type Seat,
} from '@smart-cinema/shared';

import type { SeatGrid } from './seatGrid';

/**
 * The best group for `partySize` people. The visitor's own seats count as free, since picking a new
 * group lets them go. Undefined when no group of side-by-side seats is left.
 */
export function bestGroup(
  grid: SeatGrid,
  partySize: number,
  isFreeOrMine: (seat: Seat) => boolean,
): Seat[] | undefined {
  const isFree = (position: { id: string }) => {
    const seat = grid.byId.get(position.id);
    return seat !== undefined && isFreeOrMine(seat);
  };
  const groups = findBestSeats(grid.seats, isFree, {
    partySize,
    rows: grid.rows.length,
    columns: grid.columns.length,
    limit: 1,
  });
  return groups[0]?.seatIds.flatMap((id) => grid.byId.get(id) ?? []);
}

export interface HoldChangePlan {
  add: Seat[];
  remove: Seat[];
  /**
   * - `add-first`: the hold never runs out of seats, so it keeps its timer
   * - `remove-first`: adding first would pass 10 people; the seats kept keep the timer
   * - `restart`: nothing is kept and adding first would pass 10 people, so the hold is released and
   *   a new one starts, as when the visitor unpicks every seat (docs/04 §6)
   */
  order: 'add-first' | 'remove-first' | 'restart';
}

/** How to go from the seats held now to `target`, without breaking the 10-person limit. */
export function planHoldChange(held: readonly Seat[], target: readonly Seat[]): HoldChangePlan {
  const targetIds = new Set(target.map((seat) => seat.id));
  const heldIds = new Set(held.map((seat) => seat.id));
  const add = target.filter((seat) => !heldIds.has(seat.id));
  const remove = held.filter((seat) => !targetIds.has(seat.id));
  const kept = held.length - remove.length;
  if (peopleCount(held) + peopleCount(add) <= MAX_PEOPLE_PER_BOOKING) {
    return { add, remove, order: 'add-first' };
  }
  return { add, remove, order: kept > 0 ? 'remove-first' : 'restart' };
}
