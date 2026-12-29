/**
 * The seat map's grid (docs/04 §2): which columns are aisles, each row's label, and keyboard moves
 * between seats (docs/06 §10). The map is drawn as seen from the screen, so it is always left to
 * right and the arrow keys are physical directions in every language.
 */
import type { Seat, SeatMap } from '@smart-cinema/shared';

export interface SeatGrid {
  /** One entry per grid column: a seat column, or an aisle no seat uses in any row. */
  columns: ('seat' | 'aisle')[];
  /** One entry per grid row; `label` is null for a row without seats. */
  rows: { gridRow: number; label: string | null }[];
  /** Front row first, then left to right. */
  seats: Seat[];
  byId: ReadonlyMap<string, Seat>;
}

function bySeatOrder(a: Seat, b: Seat): number {
  return a.gridRow - b.gridRow || a.gridCol - b.gridCol;
}

export function buildSeatGrid(map: SeatMap): SeatGrid {
  const used = new Set<number>();
  const labels = new Map<number, string>();
  for (const seat of map.seats) {
    for (let col = seat.gridCol; col < seat.gridCol + seat.capacity; col++) used.add(col);
    labels.set(seat.gridRow, seat.row);
  }
  const seats = [...map.seats].sort(bySeatOrder);
  return {
    columns: Array.from({ length: map.columns }, (_, col) => (used.has(col) ? 'seat' : 'aisle')),
    rows: Array.from({ length: map.rows }, (_, gridRow) => ({
      gridRow,
      label: labels.get(gridRow) ?? null,
    })),
    seats,
    byId: new Map(seats.map((seat) => [seat.id, seat])),
  };
}

/** Relative sizes, in seat widths, of an aisle, a row label and the gap between columns. */
export const AISLE_WIDTH = 0.7;
export const LABEL_WIDTH = 1.1;
export const GAP = 0.22;

/** The map's width in seat widths: row labels on both sides, columns and the gaps between them. */
export function gridWidthInSeats(grid: SeatGrid): number {
  const aisles = grid.columns.filter((column) => column === 'aisle').length;
  const seatColumns = grid.columns.length - aisles;
  return 2 * LABEL_WIDTH + seatColumns + AISLE_WIDTH * aisles + GAP * (grid.columns.length + 1);
}

export const MIN_SEAT_PX = 14;
export const MAX_SEAT_PX = 44;
/** Largest size the map picks by itself; zooming goes up to MAX_SEAT_PX. */
const FIT_MAX_SEAT_PX = 34;

/** Seat size that fits the whole room in `width` pixels, within comfortable limits. */
export function fittedSeatSize(grid: SeatGrid, width: number): number {
  const size = Math.floor(width / gridWidthInSeats(grid));
  return Math.min(FIT_MAX_SEAT_PX, Math.max(MIN_SEAT_PX, size));
}

export function clampSeatSize(size: number): number {
  return Math.min(MAX_SEAT_PX, Math.max(MIN_SEAT_PX, Math.round(size)));
}

const centre = (seat: Seat) => seat.gridCol + seat.capacity / 2;

export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

export function isArrowKey(key: string): key is ArrowKey {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
}

/**
 * The seat an arrow key moves to: the next seat in the row, or the seat straight in front or behind
 * (the nearest by column in the next row that has seats). Undefined at an edge.
 */
export function neighbour(grid: SeatGrid, from: Seat, key: ArrowKey): Seat | undefined {
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const row = grid.seats.filter((seat) => seat.gridRow === from.gridRow);
    const index = row.findIndex((seat) => seat.id === from.id);
    return row[index + (key === 'ArrowRight' ? 1 : -1)];
  }
  const step = key === 'ArrowDown' ? 1 : -1;
  for (
    let gridRow = from.gridRow + step;
    gridRow >= 0 && gridRow < grid.rows.length;
    gridRow += step
  ) {
    const row = grid.seats.filter((seat) => seat.gridRow === gridRow);
    if (row.length === 0) continue;
    return row.reduce((best, seat) =>
      Math.abs(centre(seat) - centre(from)) < Math.abs(centre(best) - centre(from)) ? seat : best,
    );
  }
  return undefined;
}

/**
 * The seat that takes keyboard focus first: one of the visitor's seats, else the free seat nearest
 * the middle of the room, else the first seat.
 */
export function startingSeat(
  grid: SeatGrid,
  isMine: (seat: Seat) => boolean,
  isFree: (seat: Seat) => boolean,
): Seat | undefined {
  const mine = grid.seats.find(isMine);
  if (mine) return mine;
  const middleRow = (grid.rows.length - 1) / 2;
  const middleCol = grid.columns.length / 2;
  const distance = (seat: Seat) =>
    Math.abs(seat.gridRow - middleRow) * 2 + Math.abs(centre(seat) - middleCol);
  const free = grid.seats.filter(isFree);
  if (free.length === 0) return grid.seats[0];
  return free.reduce((best, seat) => (distance(seat) < distance(best) ? seat : best));
}
