import { describe, expect, it } from 'vitest';

import { findBestSeats, peopleCount, type SeatPosition } from './seating';

/**
 * Builds a room from text rows, front row first: `s` standard seat, `cc` couple seat (2 columns),
 * `.` aisle or empty column. Seat ids are the row letter and the seat number, e.g. `C4`.
 */
function room(rows: string[]): { seats: SeatPosition[]; rows: number; columns: number } {
  const seats: SeatPosition[] = [];
  rows.forEach((line, gridRow) => {
    const label = String.fromCharCode(65 + gridRow);
    let number = 0;
    for (let col = 0; col < line.length; col++) {
      if (line.startsWith('cc', col)) {
        seats.push({
          id: `${label}${++number}`,
          gridRow,
          gridCol: col,
          type: 'couple',
          capacity: 2,
        });
        col++;
      } else if (line[col] === 's') {
        seats.push({
          id: `${label}${++number}`,
          gridRow,
          gridCol: col,
          type: 'standard',
          capacity: 1,
        });
      }
    }
  });
  return { seats, rows: rows.length, columns: Math.max(...rows.map((line) => line.length)) };
}

const allFree = () => true;

describe('peopleCount', () => {
  it('counts a couple seat as 2 people', () => {
    expect(peopleCount([{ capacity: 1 }, { capacity: 2 }, { capacity: 1 }])).toBe(4);
    expect(peopleCount([])).toBe(0);
  });
});

describe('findBestSeats', () => {
  const hall = room([
    'sss.ssssss.sss', // A, front
    'sss.ssssss.sss',
    'sss.ssssss.sss',
    'sss.ssssss.sss',
    'sss.ssssss.sss',
    'cccc.cccccc.cc', // F, back: couple seats
  ]);

  it('puts a party in the centre block of a row about two thirds back', () => {
    const [best] = findBestSeats(hall.seats, allFree, { partySize: 2, ...hall });
    expect(best?.seatIds).toEqual(['D6', 'D7']);
  });

  it('returns groups from different rows, best first', () => {
    const groups = findBestSeats(hall.seats, allFree, { partySize: 3, ...hall });
    expect(groups).toHaveLength(3);
    expect(new Set(groups.map((group) => group.gridRow)).size).toBe(3);
    const scores = groups.map((group) => group.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });

  it('never crosses an aisle or a taken seat', () => {
    const taken = new Set(['A5', 'B5', 'C5', 'D5', 'E5']);
    const groups = findBestSeats(hall.seats, (seat) => !taken.has(seat.id), {
      partySize: 6,
      ...hall,
      limit: 10,
    });
    // Every 6-seat block of rows A–E had a taken seat; only the back row's couple seats remain.
    expect(groups.every((group) => group.gridRow === 5)).toBe(true);
    expect(groups[0]?.seatIds).toEqual(['F3', 'F4', 'F5']);
  });

  it('prefers a couple seat for two people who ask for one', () => {
    const [best] = findBestSeats(hall.seats, allFree, {
      partySize: 2,
      ...hall,
      preference: 'couple',
    });
    expect(best?.seatIds).toHaveLength(1);
    expect(best?.seatIds[0]).toMatch(/^F/);
  });

  it('avoids leaving one lonely empty seat next to the group', () => {
    const small = room(['sssss']);
    const taken = new Set(['A1']);
    // Free: A2–A5. Taking A3–A4 would strand A2 and A5; A2–A3 or A4–A5 strand nobody... except
    // that A4–A5 leaves A2–A3 together. Either edge pair is fine; the middle pair is not.
    const [best] = findBestSeats(small.seats, (seat) => !taken.has(seat.id), {
      partySize: 2,
      ...small,
    });
    expect(best?.seatIds).not.toEqual(['A3', 'A4']);
  });

  it('follows the back and front preferences', () => {
    const [back] = findBestSeats(hall.seats, allFree, {
      partySize: 2,
      ...hall,
      preference: 'back',
    });
    const [front] = findBestSeats(hall.seats, allFree, {
      partySize: 2,
      ...hall,
      preference: 'front',
    });
    expect(back?.gridRow).toBeGreaterThan(front?.gridRow ?? Infinity);
  });

  it('finds nothing when no block is big enough', () => {
    const groups = findBestSeats(hall.seats, (seat) => seat.gridRow === 0, {
      partySize: 7,
      ...hall,
    });
    expect(groups).toEqual([]);
  });

  it('gives the same answer every time', () => {
    const first = findBestSeats(hall.seats, allFree, { partySize: 4, ...hall });
    const second = findBestSeats([...hall.seats].reverse(), allFree, { partySize: 4, ...hall });
    expect(second).toEqual(first);
  });
});
