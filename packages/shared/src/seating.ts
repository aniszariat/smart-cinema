/**
 * Seat counting and the best-seat algorithm (docs/05 §B8). Written once: the seat map's "Best
 * available" button and the assistant's `suggest_seats` tool both use it.
 */
import type { SeatType } from './enums';

/** What the algorithm needs to know about a seat. */
export interface SeatPosition {
  id: string;
  gridRow: number;
  gridCol: number;
  type: SeatType;
  capacity: 1 | 2;
}

/** People a set of seats takes: a couple seat counts as 2 (S-04). */
export function peopleCount(seats: readonly { capacity: number }[]): number {
  return seats.reduce((sum, seat) => sum + seat.capacity, 0);
}

export type SeatPreference = 'center' | 'back' | 'front' | 'couple';

export interface BestSeatsOptions {
  /** People to seat, 1–10. */
  partySize: number;
  /** Size of the grid, for the centre line and the ideal row. */
  rows: number;
  columns: number;
  preference?: SeatPreference;
  /** Groups to return; 3 by default. */
  limit?: number;
}

export interface SeatGroup {
  /** Left to right. */
  seatIds: string[];
  gridRow: number;
  /** Lower is better. */
  score: number;
}

/** Where the ideal row sits, as a share of the way from the screen to the back (docs/05 §B8). */
const IDEAL_ROW: Record<SeatPreference, number> = {
  center: 0.65,
  couple: 0.65,
  back: 0.85,
  front: 0.3,
};
const ROW_WEIGHT = 1.2;
const LONELY_SEAT_PENALTY = 0.3;
const COUPLE_FOR_OTHERS_PENALTY = 0.25;

/** Splits a row into runs of side-by-side free seats: an aisle or a taken seat ends a run. */
function freeRuns(row: SeatPosition[], isFree: (seat: SeatPosition) => boolean): SeatPosition[][] {
  const runs: SeatPosition[][] = [];
  let current: SeatPosition[] = [];
  let nextCol = -1;
  for (const seat of row) {
    const adjacent = current.length > 0 && seat.gridCol === nextCol;
    if (!isFree(seat)) {
      if (current.length) runs.push(current);
      current = [];
    } else if (adjacent) {
      current.push(seat);
    } else {
      if (current.length) runs.push(current);
      current = [seat];
    }
    nextCol = seat.gridCol + seat.capacity;
  }
  if (current.length) runs.push(current);
  return runs;
}

/**
 * Finds groups of side-by-side free seats whose capacity equals the party size, best first:
 * close to the centre line, close to the ideal row, without leaving a single empty seat next to the
 * group. Groups come from different rows where possible. Deterministic.
 */
export function findBestSeats(
  seats: readonly SeatPosition[],
  isFree: (seat: SeatPosition) => boolean,
  options: BestSeatsOptions,
): SeatGroup[] {
  const { partySize, rows, columns, preference = 'center', limit = 3 } = options;
  if (partySize < 1 || seats.length === 0) return [];

  const byRow = new Map<number, SeatPosition[]>();
  for (const seat of seats) {
    const row = byRow.get(seat.gridRow) ?? [];
    row.push(seat);
    byRow.set(seat.gridRow, row);
  }

  const middle = columns / 2;
  const lastRow = Math.max(rows - 1, 1);
  /** Two people who ask for a couple seat get one whenever a couple seat is free. */
  const wantsCouple = preference === 'couple' && partySize === 2;
  const candidates: (SeatGroup & { firstCol: number; preferred: boolean })[] = [];

  for (const [gridRow, rowSeats] of byRow) {
    rowSeats.sort((a, b) => a.gridCol - b.gridCol);
    for (const run of freeRuns(rowSeats, isFree)) {
      for (let start = 0; start < run.length; start++) {
        let people = 0;
        for (let end = start; end < run.length; end++) {
          people += run[end]?.capacity ?? 0;
          if (people > partySize) break;
          if (people < partySize) continue;

          const group = run.slice(start, end + 1);
          const first = group[0];
          const last = group[group.length - 1];
          if (!first || !last) break;
          const centre = (first.gridCol + last.gridCol + last.capacity) / 2;
          const leftOver = run.slice(0, start);
          const rightOver = run.slice(end + 1);
          const lonely =
            (leftOver.length === 1 && peopleCount(leftOver) === 1 ? LONELY_SEAT_PENALTY : 0) +
            (rightOver.length === 1 && peopleCount(rightOver) === 1 ? LONELY_SEAT_PENALTY : 0);
          const hasCouple = group.some((seat) => seat.type === 'couple');
          const couple = hasCouple && partySize !== 2 ? COUPLE_FOR_OTHERS_PENALTY : 0;
          const score =
            Math.abs(centre - middle) / middle +
            Math.abs(gridRow / lastRow - IDEAL_ROW[preference]) * ROW_WEIGHT +
            lonely +
            couple;
          candidates.push({
            seatIds: group.map((seat) => seat.id),
            gridRow,
            score,
            firstCol: first.gridCol,
            preferred: !wantsCouple || hasCouple,
          });
          break;
        }
      }
    }
  }

  candidates.sort(
    (a, b) =>
      Number(b.preferred) - Number(a.preferred) ||
      a.score - b.score ||
      a.gridRow - b.gridRow ||
      a.firstCol - b.firstCol,
  );

  const chosen: SeatGroup[] = [];
  const usedRows = new Set<number>();
  const usedSeats = new Set<string>();
  const take = (candidate: SeatGroup) => {
    chosen.push({ seatIds: candidate.seatIds, gridRow: candidate.gridRow, score: candidate.score });
    usedRows.add(candidate.gridRow);
    candidate.seatIds.forEach((id) => usedSeats.add(id));
  };
  for (const candidate of candidates) {
    if (chosen.length === limit) break;
    if (!usedRows.has(candidate.gridRow)) take(candidate);
  }
  // Not enough rows: fill with the next best groups that don't share a seat.
  for (const candidate of candidates) {
    if (chosen.length >= limit) break;
    if (chosen.some((group) => group.seatIds === candidate.seatIds)) continue;
    if (candidate.seatIds.some((id) => usedSeats.has(id))) continue;
    take(candidate);
  }
  return chosen;
}
