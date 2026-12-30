import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';

import { cx } from '../../../../components/cx';
import { useAdminT } from '../../i18n';
import {
  applyTool,
  cellKey,
  rowLabels,
  seatsOf,
  setLabel,
  setNumber,
  type Draft,
  type Tool,
} from './draft';

const CELL = 30;
const GAP = 4;
const LABEL = 36;

const cellShape = 'rounded-[7px_7px_4px_4px] text-[10px] leading-none font-semibold tabular-nums';
const seatLook = {
  standard: 'border-[1.5px] border-seat-available bg-surface-raised text-muted',
  couple: 'border-[1.5px] border-link bg-surface-raised text-muted',
};
const emptyLook = 'border border-dashed border-border-strong';
const problemLook = 'border-danger! ring-2 ring-danger/40';

/** Seats can be painted by dragging the mouse with these tools. */
const PAINTS: readonly Tool[] = ['standard', 'eraser'];

/**
 * The editor's grid (docs/06 "Seat layout editor"), always left to right like the room seen from
 * the screen. Each cell is a button that applies the tool; the arrow keys move between cells. The
 * label tool turns row labels and seat numbers into small fields.
 */
export function LayoutGrid({
  draft,
  tool,
  problemKeys,
  problemRows,
  onChange,
}: {
  draft: Draft;
  tool: Tool;
  /** Seats (by first cell) and rows to mark as wrong. */
  problemKeys: ReadonlySet<string>;
  problemRows: ReadonlySet<number>;
  onChange: (next: (draft: Draft) => Draft) => void;
}) {
  const { t } = useAdminT();
  const gridRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState({ row: 0, column: 0 });
  const painting = useRef(false);
  const lastPointer = useRef<string | null>(null);
  const labels = rowLabels(draft);
  const seats = new Map(seatsOf(draft).map((seat) => [seat.key, seat]));
  const columns = draft.cells[0]?.length ?? 0;
  const editingText = tool === 'label';

  useEffect(() => {
    const stop = () => {
      painting.current = false;
    };
    window.addEventListener('pointerup', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
    };
  }, []);

  const apply = (row: number, column: number) => {
    onChange((current) => applyTool(current, tool, row, column));
  };

  /** The cell a move lands on: the start of a couple seat for its second half. */
  const startOf = (row: number, column: number) =>
    draft.cells[row]?.[column] === 'tail' ? column - 1 : column;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (editingText) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const row = Math.min(Math.max(focus.row + move[0], 0), draft.cells.length - 1);
    let column = focus.column + move[1];
    // Stepping right from a couple seat skips its second half.
    if (move[1] === 1 && draft.cells[focus.row]?.[focus.column] === 'couple') column++;
    column = Math.min(Math.max(column, 0), columns - 1);
    column = startOf(row, column);
    setFocus({ row, column });
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${cellKey(row, column)}"]`)?.focus();
  };

  const focused = { row: focus.row, column: startOf(focus.row, focus.column) };
  const style = {
    gridTemplateColumns: `${String(LABEL)}px repeat(${String(columns)}, ${String(CELL)}px) ${String(LABEL)}px`,
    gridAutoRows: `${String(CELL)}px`,
    gap: `${String(GAP)}px`,
  } as CSSProperties;

  return (
    <div dir="ltr" className="overflow-x-auto pt-2 pb-1 [scrollbar-width:thin]">
      <div className="mx-auto w-max">
        <div aria-hidden="true" className="mb-5 grid justify-items-center gap-1">
          <div className="h-2.5 w-[86%] rounded-[50%_50%_0_0/100%_100%_0_0] border-t-[3px] border-muted" />
          <span className="text-caption tracking-[0.2em] text-muted uppercase">
            {t('seats.screen', { ns: 'translation' })}
          </span>
        </div>
        <div
          ref={gridRef}
          role="group"
          aria-label={t('layout.grid')}
          onKeyDown={onKeyDown}
          className="grid"
          style={style}
        >
          {draft.cells.map((cells, row) => {
            const label = labels[row] ?? null;
            const gridRow = row + 1;
            return [
              <RowLabel
                key={`${String(row)}-start`}
                row={row}
                label={label}
                editable={editingText && label !== null}
                wrong={problemRows.has(row)}
                gridRow={gridRow}
                column={1}
                onChange={onChange}
              />,
              ...cells.map((cell, column) => {
                if (cell === 'tail') return null;
                const key = cellKey(row, column);
                const seat = seats.get(key);
                const placement = {
                  gridRow,
                  gridColumn: `${String(column + 2)} / span ${cell === 'couple' ? '2' : '1'}`,
                };
                if (editingText) {
                  return seat ? (
                    <SeatNumber
                      key={key}
                      cellKey={key}
                      value={draft.numbers[key] ?? seat.number}
                      label={t('layout.seatNumber', { row: label ?? '', column: column + 1 })}
                      couple={cell === 'couple'}
                      wrong={problemKeys.has(key)}
                      style={placement}
                      onChange={onChange}
                    />
                  ) : (
                    <span
                      key={key}
                      aria-hidden="true"
                      className={cx(cellShape, emptyLook, 'opacity-60')}
                      style={placement}
                    />
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    data-cell={key}
                    tabIndex={focused.row === row && focused.column === column ? 0 : -1}
                    aria-label={
                      seat
                        ? t('layout.cell.seat', {
                            row: seat.row,
                            number: seat.number,
                            type: t(`layout.type.${seat.type}`),
                          })
                        : t('layout.cell.empty', { row: label ?? row + 1, column: column + 1 })
                    }
                    title={seat ? `${seat.row}${String(seat.number)}` : undefined}
                    onFocus={() => {
                      setFocus({ row, column });
                    }}
                    onPointerDown={(event) => {
                      lastPointer.current = event.pointerType;
                      if (event.pointerType !== 'mouse' || event.button !== 0) return;
                      painting.current = PAINTS.includes(tool);
                      apply(row, column);
                    }}
                    onPointerEnter={(event) => {
                      if (painting.current && event.buttons === 1) apply(row, column);
                    }}
                    onClick={() => {
                      // The mouse placed the seat on press; keys and touch place it here.
                      if (lastPointer.current !== 'mouse') apply(row, column);
                      lastPointer.current = null;
                    }}
                    className={cx(
                      cellShape,
                      'cursor-pointer p-0 transition-colors hover:bg-hover',
                      seat ? seatLook[seat.type] : emptyLook,
                      problemKeys.has(key) && problemLook,
                    )}
                    style={placement}
                  >
                    {seat?.number}
                  </button>
                );
              }),
              <span
                key={`${String(row)}-end`}
                aria-hidden="true"
                className="grid place-items-center text-[13px] font-semibold text-muted"
                style={{ gridRow, gridColumn: columns + 2 }}
              >
                {label}
              </span>,
            ];
          })}
        </div>
      </div>
    </div>
  );
}

function RowLabel({
  row,
  label,
  editable,
  wrong,
  gridRow,
  column,
  onChange,
}: {
  row: number;
  label: string | null;
  editable: boolean;
  wrong: boolean;
  gridRow: number;
  column: number;
  onChange: (next: (draft: Draft) => Draft) => void;
}) {
  const { t } = useAdminT();
  if (!editable) {
    return (
      <span
        aria-hidden="true"
        className={cx(
          'grid place-items-center text-[13px] font-semibold',
          wrong ? 'text-danger' : 'text-muted',
        )}
        style={{ gridRow, gridColumn: column }}
      >
        {label}
      </span>
    );
  }
  return (
    <input
      aria-label={t('layout.rowLabel', { row: row + 1 })}
      aria-invalid={wrong || undefined}
      value={label ?? ''}
      maxLength={3}
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => {
        const value = event.currentTarget.value.replace(/[^a-z0-9]/gi, '');
        onChange((draft) => setLabel(draft, row, value));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.value.trim()) onChange((draft) => setLabel(draft, row, null));
      }}
      className={cx(
        'h-full w-full rounded-md border border-link bg-bg text-center text-[13px] font-semibold text-text uppercase',
        wrong && problemLook,
      )}
      style={{ gridRow, gridColumn: column }}
    />
  );
}

function SeatNumber({
  cellKey: key,
  value,
  label,
  couple,
  wrong,
  style,
  onChange,
}: {
  cellKey: string;
  value: number;
  label: string;
  couple: boolean;
  wrong: boolean;
  style: CSSProperties;
  onChange: (next: (draft: Draft) => Draft) => void;
}) {
  return (
    <input
      aria-label={label}
      aria-invalid={wrong || undefined}
      inputMode="numeric"
      autoComplete="off"
      maxLength={2}
      value={Number.isNaN(value) ? '' : String(value)}
      onChange={(event) => {
        const digits = event.currentTarget.value.replace(/\D/g, '').slice(0, 2);
        onChange((draft) => setNumber(draft, key, digits ? Number(digits) : Number.NaN));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.value) onChange((draft) => setNumber(draft, key, null));
      }}
      className={cx(
        cellShape,
        'w-full bg-bg p-0 text-center text-text',
        couple ? seatLook.couple : seatLook.standard,
        wrong && problemLook,
      )}
      style={style}
    />
  );
}
