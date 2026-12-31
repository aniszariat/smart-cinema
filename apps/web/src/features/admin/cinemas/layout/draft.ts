/**
 * The seat layout editor's draft (docs/01 AD-03): a grid of cells where seats are placed, with row
 * labels and seat numbers given in order unless typed in. Pure functions, so the rules are tested
 * without a screen.
 */
import {
  LAYOUT_MAX_COLUMNS,
  LAYOUT_MAX_ROWS,
  layoutProblems,
  type LayoutSeat,
  type SaveLayoutBody,
  type ScreenLayout,
  type SeatType,
} from '@smart-cinema/shared';

/** A couple seat starts in one cell and covers the next one too (its `tail`). */
export type Cell = 'empty' | 'standard' | 'couple' | 'tail';
export type Tool = 'standard' | 'couple' | 'eraser' | 'label';
export const TOOLS: readonly Tool[] = ['standard', 'couple', 'eraser', 'label'];

export interface Draft {
  /** [gridRow][gridCol]; row 0 is the front row, nearest the screen. */
  cells: Cell[][];
  /** Row labels typed in, by grid row; the others are given in order. */
  labels: Readonly<Record<number, string>>;
  /** Seat numbers typed in, by the seat's first cell (`row:column`); the others count from 1. */
  numbers: Readonly<Record<string, number>>;
}

/** The grid a screen without seats starts with. */
export const NEW_ROWS = 10;
export const NEW_COLUMNS = 18;

export const cellKey = (row: number, column: number) => `${String(row)}:${String(column)}`;

export function emptyDraft(rows = NEW_ROWS, columns = NEW_COLUMNS): Draft {
  return {
    cells: Array.from({ length: rows }, () => Array.from({ length: columns }, () => 'empty')),
    labels: {},
    numbers: {},
  };
}

/** A, B … Z, then AA, AB …: the label of the n-th row with seats, counted from 0. */
export function autoLabel(index: number): string {
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  }
  return label;
}

const isSeat = (cell: Cell | undefined): cell is 'standard' | 'couple' =>
  cell === 'standard' || cell === 'couple';

export interface DraftSeat extends Omit<LayoutSeat, 'number'> {
  /** NaN while a typed number is not a number yet. */
  number: number;
  key: string;
}

/** Each row's label, or null for a row without seats. */
export function rowLabels(draft: Draft): (string | null)[] {
  let next = 0;
  return draft.cells.map((cells, row) =>
    cells.some(isSeat) ? (draft.labels[row] ?? autoLabel(next++)) : null,
  );
}

/** The draft's seats, front row first, then left to right. */
export function seatsOf(draft: Draft): DraftSeat[] {
  const labels = rowLabels(draft);
  return draft.cells.flatMap((cells, gridRow) => {
    let position = 0;
    return cells.flatMap((cell, gridCol) => {
      if (!isSeat(cell)) return [];
      position++;
      const key = cellKey(gridRow, gridCol);
      return [
        {
          key,
          row: labels[gridRow] ?? '',
          number: draft.numbers[key] ?? position,
          gridRow,
          gridCol,
          type: cell satisfies SeatType,
        },
      ];
    });
  });
}

export function draftFromLayout(layout: ScreenLayout): Draft {
  if (layout.seats.length === 0) {
    return emptyDraft(Math.max(layout.rows, NEW_ROWS), Math.max(layout.columns, NEW_COLUMNS));
  }
  const cells: Cell[][] = Array.from({ length: layout.rows }, () =>
    Array.from({ length: layout.columns }, (): Cell => 'empty'),
  );
  for (const seat of layout.seats) {
    const row = cells[seat.gridRow];
    if (!row) continue;
    row[seat.gridCol] = seat.type;
    if (seat.type === 'couple') row[seat.gridCol + 1] = 'tail';
  }
  // What the saved layout says differently from the order is kept as typed in.
  const given = seatsOf({ cells, labels: {}, numbers: {} });
  const labels: Record<number, string> = {};
  const numbers: Record<string, number> = {};
  for (const seat of layout.seats) {
    const auto = given.find((g) => g.gridRow === seat.gridRow && g.gridCol === seat.gridCol);
    if (!auto) continue;
    if (auto.row !== seat.row) labels[seat.gridRow] = seat.row;
    if (auto.number !== seat.number) numbers[auto.key] = seat.number;
  }
  return { cells, labels, numbers };
}

/** The record without one key. */
function without<V>(record: Readonly<Record<string, V>>, key: string | number): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== String(key)));
}

/** Empties the seat in a cell (a couple seat whole); returns the column where it started. */
function clearCell(row: Cell[], column: number): number | null {
  const cell = row[column];
  if (cell === 'couple') {
    row[column] = 'empty';
    if (row[column + 1] === 'tail') row[column + 1] = 'empty';
    return column;
  }
  if (cell === 'tail') {
    row[column] = 'empty';
    if (row[column - 1] === 'couple') row[column - 1] = 'empty';
    return column - 1;
  }
  if (cell === 'standard') {
    row[column] = 'empty';
    return column;
  }
  return null;
}

/**
 * A seat placed or erased with a tool. A seat replaces whatever was in its cells; a couple seat
 * needs the next cell in the row; the label tool places nothing. Returns the same draft when
 * nothing changes.
 */
export function applyTool(draft: Draft, tool: Tool, gridRow: number, gridCol: number): Draft {
  const current = draft.cells[gridRow];
  if (!current || gridCol >= current.length || tool === 'label') return draft;
  const was = current[gridCol];
  if (tool === 'standard' && was === 'standard') return draft;
  if (tool === 'couple' && was === 'couple') return draft;
  if (tool === 'eraser' && was === 'empty') return draft;
  if (tool === 'couple' && gridCol + 1 >= current.length) return draft;
  const row = [...current];
  // A seat that goes away takes its typed number with it.
  const cleared = [clearCell(row, gridCol)];
  if (tool === 'standard') row[gridCol] = 'standard';
  if (tool === 'couple') {
    cleared.push(clearCell(row, gridCol + 1));
    row[gridCol] = 'couple';
    row[gridCol + 1] = 'tail';
  }
  const numbers = cleared.reduce<Record<string, number>>(
    (kept, column) => (column === null ? kept : without(kept, cellKey(gridRow, column))),
    { ...draft.numbers },
  );
  const cells = draft.cells.map((cells, index) => (index === gridRow ? row : cells));
  const labels = row.some(isSeat) ? draft.labels : without(draft.labels, gridRow);
  return { cells, labels, numbers };
}

export function setLabel(draft: Draft, gridRow: number, label: string | null): Draft {
  const labels =
    label === null
      ? without(draft.labels, gridRow)
      : { ...draft.labels, [gridRow]: label.toUpperCase() };
  return { ...draft, labels };
}

export function setNumber(draft: Draft, key: string, number: number | null): Draft {
  const numbers =
    number === null ? without(draft.numbers, key) : { ...draft.numbers, [key]: number };
  return { ...draft, numbers };
}

export const canAddRow = (draft: Draft) => draft.cells.length < LAYOUT_MAX_ROWS;
export const canAddColumn = (draft: Draft) => (draft.cells[0]?.length ?? 0) < LAYOUT_MAX_COLUMNS;

export function addRow(draft: Draft): Draft {
  if (!canAddRow(draft)) return draft;
  const columns = draft.cells[0]?.length ?? NEW_COLUMNS;
  return { ...draft, cells: [...draft.cells, Array.from({ length: columns }, () => 'empty')] };
}

export function addColumn(draft: Draft): Draft {
  if (!canAddColumn(draft)) return draft;
  return { ...draft, cells: draft.cells.map((cells) => [...cells, 'empty']) };
}

export interface Counts {
  standard: number;
  couple: number;
  /** People: a couple seat seats 2. */
  capacity: number;
  rowsWithSeats: number;
}

export function countsOf(draft: Draft): Counts {
  const seats = seatsOf(draft);
  const couple = seats.filter((seat) => seat.type === 'couple').length;
  return {
    standard: seats.length - couple,
    couple,
    capacity: seats.length + couple,
    rowsWithSeats: new Set(seats.map((seat) => seat.gridRow)).size,
  };
}

export type DraftProblem =
  | { code: 'empty' }
  | { code: 'label'; gridRow: number }
  | { code: 'number'; key: string }
  | { code: 'duplicate'; key: string; seat: string }
  | { code: 'overlap'; key: string };

/** What stops the draft from being saved: the contract's checks and the typed-in values. */
export function draftProblems(draft: Draft): DraftProblem[] {
  const seats = seatsOf(draft);
  const problems: DraftProblem[] = [];
  const labels = rowLabels(draft);
  labels.forEach((label, gridRow) => {
    if (label !== null && !/^[A-Z0-9]{1,3}$/.test(label)) problems.push({ code: 'label', gridRow });
  });
  for (const seat of seats) {
    if (!Number.isInteger(seat.number) || seat.number < 1 || seat.number > 99) {
      problems.push({ code: 'number', key: seat.key });
    }
  }
  for (const problem of layoutProblems(draft.cells.length, draft.cells[0]?.length ?? 0, seats)) {
    const seat = problem.seat === null ? undefined : seats[problem.seat];
    if (problem.code === 'empty') problems.push({ code: 'empty' });
    else if (seat && problem.code === 'duplicate') {
      problems.push({
        code: 'duplicate',
        key: seat.key,
        seat: `${seat.row}${String(seat.number)}`,
      });
    } else if (seat) problems.push({ code: 'overlap', key: seat.key });
  }
  return problems;
}

/**
 * The layout to save: empty rows and columns at the edges are left out, so spare cells never
 * change what customers see.
 */
export function layoutBody(draft: Draft): SaveLayoutBody {
  const seats = seatsOf(draft);
  const top = Math.min(...seats.map((seat) => seat.gridRow));
  const bottom = Math.max(...seats.map((seat) => seat.gridRow));
  const left = Math.min(...seats.map((seat) => seat.gridCol));
  const right = Math.max(...seats.map((seat) => seat.gridCol + (seat.type === 'couple' ? 1 : 0)));
  return {
    rows: bottom - top + 1,
    columns: right - left + 1,
    seats: seats.map(({ row, number, gridRow, gridCol, type }) => ({
      row,
      number,
      gridRow: gridRow - top,
      gridCol: gridCol - left,
      type,
    })),
  };
}

/** Two drafts customers would see the same way. */
export function sameSeats(a: Draft, b: Draft): boolean {
  const view = (draft: Draft) =>
    seatsOf(draft).length === 0 ? '[]' : JSON.stringify(layoutBody(draft));
  return view(a) === view(b);
}
