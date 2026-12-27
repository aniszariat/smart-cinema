/**
 * Seat layouts by room size (roughly 80 to 300 seats, couple seats in the back row of most screens,
 * docs/01 §8). Row A is the front row. Aisles are empty grid columns; the two front rows leave out
 * their outermost seats. Same layouts as the approved D1 prototype.
 */
import type { DemoLayout, DemoSeat, LayoutSize } from './types';

interface LayoutSpec {
  rows: number;
  /** Seats across a full row. */
  seatsPerRow: number;
  /** An aisle follows this many seats from the left. */
  aislesAfter: readonly number[];
  /** Whether the back row has couple seats. */
  coupleBackRow: boolean;
}

export const LAYOUT_SPECS: Readonly<Record<LayoutSize, LayoutSpec>> = {
  xl: { rows: 13, seatsPerRow: 22, aislesAfter: [5, 17], coupleBackRow: true },
  l: { rows: 12, seatsPerRow: 20, aislesAfter: [5, 15], coupleBackRow: true },
  m: { rows: 10, seatsPerRow: 16, aislesAfter: [4, 12], coupleBackRow: true },
  s: { rows: 8, seatsPerRow: 12, aislesAfter: [6], coupleBackRow: true },
  '4dx': { rows: 7, seatsPerRow: 14, aislesAfter: [7], coupleBackRow: false },
};

const ROW_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const TRIMMED_FRONT_ROWS = 2;

function sections(spec: LayoutSpec): number[] {
  const widths: number[] = [];
  let previous = 0;
  for (const edge of [...spec.aislesAfter, spec.seatsPerRow]) {
    widths.push(edge - previous);
    previous = edge;
  }
  return widths;
}

export function buildLayout(size: LayoutSize): DemoLayout {
  const spec = LAYOUT_SPECS[size];
  const widths = sections(spec);
  const seats: DemoSeat[] = [];

  for (let row = 0; row < spec.rows; row++) {
    const rowLabel = ROW_LABELS.charAt(row);
    const couples = spec.coupleBackRow && row === spec.rows - 1;
    let col = 0;
    let seatNumber = 0;

    widths.forEach((width, section) => {
      if (section > 0) col++; // aisle column
      const first = section === 0;
      const last = section === widths.length - 1;

      if (couples) {
        const pairs = Math.floor(width / 2);
        const spare = width - pairs * 2;
        // An odd section keeps its spare column on the outer side.
        if (first) col += spare;
        for (let i = 0; i < pairs; i++) {
          seats.push({
            rowLabel,
            seatNumber: ++seatNumber,
            gridRow: row,
            gridCol: col,
            type: 'couple',
            capacity: 2,
          });
          col += 2;
        }
        if (!first) col += spare;
        return;
      }

      for (let i = 0; i < width; i++) {
        const outermost = (first && i === 0) || (last && i === width - 1);
        if (row < TRIMMED_FRONT_ROWS && outermost) {
          col++;
          continue;
        }
        seats.push({
          rowLabel,
          seatNumber: ++seatNumber,
          gridRow: row,
          gridCol: col,
          type: 'standard',
          capacity: 1,
        });
        col++;
      }
    });
  }

  return {
    size,
    rows: spec.rows,
    columns: spec.seatsPerRow + spec.aislesAfter.length,
    seats,
    capacity: seats.reduce((sum, seat) => sum + seat.capacity, 0),
  };
}

export const LAYOUTS: Readonly<Record<LayoutSize, DemoLayout>> = {
  xl: buildLayout('xl'),
  l: buildLayout('l'),
  m: buildLayout('m'),
  s: buildLayout('s'),
  '4dx': buildLayout('4dx'),
};
