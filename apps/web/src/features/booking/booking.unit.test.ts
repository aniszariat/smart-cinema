import type { Seat, SeatMap } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import { bestGroup, planHoldChange } from './bestSeats';
import { dueWarning, formatCountdown, holdDeadline, secondsLeft } from './countdown';
import {
  buildSeatGrid,
  fittedSeatSize,
  gridWidthInSeats,
  neighbour,
  startingSeat,
} from './seatGrid';

/** A small room: rows A–C of 4 seats with an aisle after 2, and a back row of 2 couple seats. */
function room(): SeatMap {
  const seats: Seat[] = [];
  for (const [gridRow, row] of ['A', 'B', 'C'].entries()) {
    for (const [index, gridCol] of [0, 1, 3, 4].entries()) {
      seats.push({
        id: `${row}${String(index + 1)}`,
        row,
        number: index + 1,
        gridRow,
        gridCol,
        type: 'standard',
        capacity: 1,
        status: 'available',
      });
    }
  }
  seats.push(
    {
      id: 'D1',
      row: 'D',
      number: 1,
      gridRow: 4,
      gridCol: 0,
      type: 'couple',
      capacity: 2,
      status: 'available',
    },
    {
      id: 'D2',
      row: 'D',
      number: 2,
      gridRow: 4,
      gridCol: 3,
      type: 'couple',
      capacity: 2,
      status: 'booked',
    },
  );
  return { showtimeId: 's', rows: 5, columns: 5, seats };
}

describe('seat grid', () => {
  const grid = buildSeatGrid(room());
  const seat = (id: string) => {
    const found = grid.byId.get(id);
    if (!found) throw new Error(id);
    return found;
  };

  it('finds aisles, row labels and empty rows', () => {
    expect(grid.columns).toEqual(['seat', 'seat', 'aisle', 'seat', 'seat']);
    expect(grid.rows.map((row) => row.label)).toEqual(['A', 'B', 'C', null, 'D']);
  });

  it('fits the room to the width, within limits', () => {
    expect(gridWidthInSeats(grid)).toBeCloseTo(2.2 + 4 + 0.7 + 0.22 * 6);
    expect(fittedSeatSize(grid, 200)).toBe(24);
    expect(fittedSeatSize(grid, 20)).toBe(14);
    expect(fittedSeatSize(grid, 2000)).toBe(34);
  });

  it('moves along a row and to the nearest seat in the next row with seats', () => {
    expect(neighbour(grid, seat('A2'), 'ArrowRight')?.id).toBe('A3');
    expect(neighbour(grid, seat('A1'), 'ArrowLeft')).toBeUndefined();
    expect(neighbour(grid, seat('A3'), 'ArrowDown')?.id).toBe('B3');
    // Row 3 is empty: down from C goes to the couple seats.
    expect(neighbour(grid, seat('C4'), 'ArrowDown')?.id).toBe('D2');
    expect(neighbour(grid, seat('D1'), 'ArrowUp')?.id).toBe('C1');
  });

  it('starts keyboard focus on the visitor’s seat, else a free seat near the middle', () => {
    const free = (s: Seat) => s.status === 'available';
    expect(startingSeat(grid, (s) => s.id === 'C4', free)?.id).toBe('C4');
    expect(['C2', 'C3']).toContain(startingSeat(grid, () => false, free)?.id);
  });
});

describe('best available', () => {
  const grid = buildSeatGrid(room());
  const free = (s: Seat) => s.status === 'available';

  it('picks side-by-side seats for the party, never across an aisle', () => {
    const group = bestGroup(grid, 2, free)?.map((s) => s.id) ?? [];
    expect(group).toHaveLength(2);
    expect(group[0]?.[0]).toBe(group[1]?.[0]);
    expect(bestGroup(grid, 3, free)).toBeUndefined();
  });

  it('keeps the timer: adds before removing, unless that passes 10 people', () => {
    const seats = (n: number, prefix: string) =>
      Array.from(
        { length: n },
        (_, i) => ({ ...room().seats[0], id: `${prefix}${String(i)}` }) as Seat,
      );
    const held = seats(4, 'h');
    const target = [...seats(2, 'h'), ...seats(4, 't')];
    expect(planHoldChange(held, target)).toMatchObject({ order: 'add-first' });
    expect(planHoldChange(seats(8, 'h'), [...seats(1, 'h'), ...seats(6, 't')]).order).toBe(
      'remove-first',
    );
    expect(planHoldChange(seats(8, 'h'), seats(6, 't')).order).toBe('restart');
  });
});

describe('countdown', () => {
  it('counts the server’s time left on this device’s clock', () => {
    const deadline = holdDeadline(
      { expiresAt: '2026-12-28T10:08:00Z', serverNow: '2026-12-28T10:00:00Z' },
      1_000_000,
    );
    expect(deadline).toBe(1_000_000 + 8 * 60_000);
    expect(secondsLeft(deadline, 1_000_000)).toBe(480);
    expect(secondsLeft(deadline, 1_000_000 + 479_001)).toBe(1);
    expect(secondsLeft(deadline, deadline + 5000)).toBe(0);
  });

  it('shows minutes and seconds', () => {
    expect(formatCountdown(480)).toBe('8:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(0)).toBe('0:00');
  });

  it('warns once at 2:00 and once at 1:00', () => {
    expect(dueWarning(480, 121, 120)).toBe(120);
    expect(dueWarning(480, 120, 119)).toBeUndefined();
    expect(dueWarning(480, 61, 60)).toBe(60);
    // A tab that slept past both: only the most urgent.
    expect(dueWarning(480, 200, 50)).toBe(60);
    // A hold that started under 2:00 skips that warning.
    expect(dueWarning(90, 121, 120)).toBeUndefined();
  });
});
