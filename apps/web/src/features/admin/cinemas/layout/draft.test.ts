import type { ScreenLayout } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import {
  addColumn,
  addRow,
  applyTool,
  autoLabel,
  countsOf,
  draftFromLayout,
  draftProblems,
  emptyDraft,
  layoutBody,
  sameSeats,
  seatsOf,
  setLabel,
  setNumber,
  type Draft,
} from './draft';

/** Places seats with one tool along a row. */
function place(draft: Draft, tool: 'standard' | 'couple', row: number, columns: number[]): Draft {
  return columns.reduce((next, column) => applyTool(next, tool, row, column), draft);
}

const names = (draft: Draft) => seatsOf(draft).map((seat) => `${seat.row}${String(seat.number)}`);

describe('seat layout draft', () => {
  it('labels rows with seats in order and numbers seats from the start of each row', () => {
    expect([0, 25, 26, 27, 51, 52].map(autoLabel)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA']);
    let draft = emptyDraft(4, 8);
    draft = place(draft, 'standard', 1, [2, 3, 5]);
    draft = place(draft, 'couple', 3, [1, 4]);
    // The empty front row has no label; a couple seat is one seat across two cells.
    expect(names(draft)).toEqual(['A1', 'A2', 'A3', 'B1', 'B2']);
    expect(countsOf(draft)).toEqual({ standard: 3, couple: 2, capacity: 7, rowsWithSeats: 2 });
  });

  it('replaces what a seat lands on and erases couple seats whole', () => {
    let draft = place(emptyDraft(2, 6), 'couple', 0, [0, 2]);
    // A couple seat on the tail of another takes that one's place.
    draft = applyTool(draft, 'couple', 0, 1);
    expect(draft.cells[0]).toEqual(['empty', 'couple', 'tail', 'empty', 'empty', 'empty']);
    // A standard seat on the tail erases the whole couple seat.
    draft = applyTool(draft, 'standard', 0, 2);
    expect(draft.cells[0]).toEqual(['empty', 'empty', 'standard', 'empty', 'empty', 'empty']);
    // No couple seat in the last cell; erasing an empty cell changes nothing.
    expect(applyTool(draft, 'couple', 0, 5)).toBe(draft);
    expect(applyTool(draft, 'eraser', 1, 0)).toBe(draft);
    expect(applyTool(draft, 'label', 0, 0)).toBe(draft);
    expect(applyTool(draft, 'eraser', 0, 2).cells[0]).toEqual(Array(6).fill('empty'));
  });

  it('keeps typed labels and numbers, and finds the ones that clash', () => {
    let draft = place(emptyDraft(3, 6), 'standard', 0, [0, 1, 2]);
    draft = place(draft, 'standard', 1, [0, 1]);
    draft = setLabel(draft, 1, 'k');
    draft = setNumber(draft, '0:0', 10);
    expect(names(draft)).toEqual(['A10', 'A2', 'A3', 'K1', 'K2']);
    expect(draftProblems(draft)).toEqual([]);

    // Row K renamed A: its second seat is called A2 like the first row's.
    draft = setLabel(draft, 1, 'A');
    expect(draftProblems(draft)).toEqual([{ code: 'duplicate', key: '1:1', seat: 'A2' }]);
    draft = setLabel(draft, 1, '');
    expect(draftProblems(draft)).toContainEqual({ code: 'label', gridRow: 1 });
    draft = setLabel(draft, 1, null);
    draft = setNumber(draft, '0:1', Number.NaN);
    expect(draftProblems(draft)).toEqual([{ code: 'number', key: '0:1' }]);
    // Erasing a seat forgets its typed number; a row without seats forgets its label.
    draft = applyTool(draft, 'eraser', 0, 1);
    draft = setLabel(draft, 1, 'Q');
    draft = applyTool(applyTool(draft, 'eraser', 1, 0), 'eraser', 1, 1);
    expect(draft.numbers).toEqual({ '0:0': 10 });
    expect(draft.labels).toEqual({});
    expect(draftProblems(emptyDraft())).toEqual([{ code: 'empty' }]);
  });

  it('saves the seats without the empty edges, and reads a saved layout back', () => {
    let draft = addColumn(addRow(emptyDraft(4, 8)));
    draft = place(draft, 'standard', 2, [3, 4]);
    draft = place(draft, 'couple', 3, [2]);
    draft = setNumber(draft, '2:4', 7);
    const body = layoutBody(draft);
    expect(body).toEqual({
      rows: 2,
      columns: 3,
      seats: [
        { row: 'A', number: 1, gridRow: 0, gridCol: 1, type: 'standard' },
        { row: 'A', number: 7, gridRow: 0, gridCol: 2, type: 'standard' },
        { row: 'B', number: 1, gridRow: 1, gridCol: 0, type: 'couple' },
      ],
    });

    const saved: ScreenLayout = {
      screen: { id: 's', name: 'Salle 1', cinema: { id: 'c', name: 'Cinema' } },
      version: 2,
      rows: body.rows,
      columns: body.columns,
      seats: body.seats.map((seat, index) => ({
        ...seat,
        id: String(index),
        capacity: seat.type === 'couple' ? 2 : 1,
      })),
      versions: [],
    };
    const back = draftFromLayout(saved);
    expect(back.numbers).toEqual({ '0:2': 7 });
    expect(sameSeats(back, draft)).toBe(true);
    expect(sameSeats(back, applyTool(back, 'eraser', 0, 1))).toBe(false);
    // A screen without seats starts with a blank grid to draw on.
    expect(draftFromLayout({ ...saved, version: 0, rows: 0, columns: 0, seats: [] }).cells).toEqual(
      emptyDraft().cells,
    );
  });
});
