import type { Price, Seat, SeatMapStatus } from '@smart-cinema/shared';
import { useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { formatPrice } from '../../lib/format';
import { coupleDivider, SEAT_COLOURS, SEAT_ICON, seatShape } from './seatStyles';
import {
  AISLE_WIDTH,
  GAP,
  isArrowKey,
  LABEL_WIDTH,
  neighbour,
  startingSeat,
  type SeatGrid,
} from './seatGrid';

/**
 * A pick pulses; every other change fades in (docs/06 §6). The animation runs when the state's
 * classes arrive, so each change of state plays it once.
 */
const SEAT_BEHAVIOUR: Record<SeatMapStatus, string> = {
  available:
    'cursor-pointer animate-fade-in hover:bg-[color-mix(in_srgb,var(--color-seat-available)_28%,transparent)]',
  mine: 'cursor-pointer animate-pulse-once',
  held: 'cursor-not-allowed animate-fade-in',
  booked: 'cursor-not-allowed animate-fade-in',
  blocked: 'cursor-not-allowed animate-fade-in',
};

export function SeatIcon({ status }: { status: SeatMapStatus }) {
  const icon = SEAT_ICON[status];
  return icon ? (
    <Icon name={icon} strokeWidth={2.4} className="size-[62%] max-w-[calc(var(--seat)*0.62)]" />
  ) : null;
}

interface SeatMapProps {
  grid: SeatGrid;
  /** The showtime's prices, read out with each seat; none in the back office's preview. */
  prices?: readonly Pick<Price, 'seatType' | 'priceTnd'>[];
  /** Seat size in px; the rest of the map scales with it. */
  seatSize: number;
  statusOf: (seat: Seat) => SeatMapStatus;
  onToggle: (seat: Seat) => void;
  /** Seats to ring briefly: someone took them first. */
  lost: ReadonlySet<string>;
  ref?: Ref<HTMLDivElement>;
}

/**
 * The room as seen from the screen (docs/06 §9): always left to right, row labels on both sides,
 * aisles as narrower empty columns. One seat at a time takes keyboard focus; the arrow keys move it
 * (docs/06 §10).
 */
export function SeatMap({ grid, prices, seatSize, statusOf, onToggle, lost, ref }: SeatMapProps) {
  const { t } = useTranslation();
  const lang = useLocale();
  const [focusId, setFocusId] = useState<string | null>(null);

  const priceOf = new Map(prices?.map((price) => [price.seatType, price.priceTnd]));
  const focused =
    (focusId !== null ? grid.byId.get(focusId) : undefined) ??
    startingSeat(
      grid,
      (seat) => statusOf(seat) === 'mine',
      (seat) => statusOf(seat) === 'available',
    );

  const label = (seat: Seat, status: SeatMapStatus) => {
    const price = priceOf.get(seat.type);
    return t(price === undefined ? 'seats.seatLabelNoPrice' : 'seats.seatLabel', {
      row: seat.row,
      number: seat.number,
      type: t(`seats.type.${seat.type}`),
      price: price === undefined ? '' : formatPrice(price, lang),
      status: t(`seats.status.${status}`),
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!focused || !isArrowKey(event.key)) return;
    const next = neighbour(grid, focused, event.key);
    event.preventDefault();
    if (!next) return;
    setFocusId(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-seat="${next.id}"]`)?.focus();
  };

  const columns = grid.columns
    .map((column) => (column === 'seat' ? 'var(--seat)' : `calc(var(--seat) * ${AISLE_WIDTH})`))
    .join(' ');
  const style = {
    '--seat': `${seatSize}px`,
    gridTemplateColumns: `calc(var(--seat) * ${LABEL_WIDTH}) ${columns} calc(var(--seat) * ${LABEL_WIDTH})`,
    gridTemplateRows: `calc(var(--seat) * 3 + 16px) repeat(${grid.rows.length}, var(--seat))`,
    gap: `calc(var(--seat) * ${GAP})`,
  } as CSSProperties;
  const lastColumn = grid.columns.length + 2;

  return (
    <div
      ref={ref}
      dir="ltr"
      role="group"
      aria-label={t('seats.map')}
      onKeyDown={onKeyDown}
      className="mx-auto grid w-max"
      style={style}
    >
      <Screen label={t('seats.screen')} lastColumn={lastColumn} />
      {grid.rows.map(({ gridRow, label: rowLabel }) =>
        rowLabel === null ? null : (
          <RowLabels key={gridRow} label={rowLabel} gridRow={gridRow + 2} lastColumn={lastColumn} />
        ),
      )}
      {grid.seats.map((seat) => {
        const status = statusOf(seat);
        const clickable = status === 'available' || status === 'mine';
        return (
          <button
            key={seat.id}
            type="button"
            data-seat={seat.id}
            tabIndex={seat.id === focused?.id ? 0 : -1}
            aria-pressed={status === 'mine'}
            aria-disabled={clickable ? undefined : true}
            aria-label={label(seat, status)}
            onClick={() => {
              setFocusId(seat.id);
              onToggle(seat);
            }}
            className={cx(
              seatShape,
              SEAT_COLOURS[status],
              SEAT_BEHAVIOUR[status],
              seat.capacity === 2 && status === 'available' && coupleDivider,
            )}
            style={{
              gridRow: seat.gridRow + 2,
              gridColumn: `${seat.gridCol + 2} / span ${seat.capacity}`,
            }}
          >
            <SeatIcon status={status} />
            {lost.has(seat.id) && (
              <span className="pointer-events-none absolute -inset-1.25 animate-seat-ring rounded-[inherit] border-2 border-danger" />
            )}
          </button>
        );
      })}
    </div>
  );
}

function RowLabels({
  label,
  gridRow,
  lastColumn,
}: {
  label: string;
  gridRow: number;
  lastColumn: number;
}) {
  const className =
    'grid place-items-center font-medium text-muted text-[length:max(11px,calc(var(--seat)*0.45))] leading-none';
  return (
    <>
      <span aria-hidden="true" className={className} style={{ gridRow, gridColumn: 1 }}>
        {label}
      </span>
      <span aria-hidden="true" className={className} style={{ gridRow, gridColumn: lastColumn }}>
        {label}
      </span>
    </>
  );
}

/** The curved screen line across the seat columns. */
function Screen({ label, lastColumn }: { label: string; lastColumn: number }) {
  return (
    <div
      aria-hidden="true"
      className="relative"
      style={{ gridRow: 1, gridColumn: `2 / ${lastColumn}` }}
    >
      <svg
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-[calc(var(--seat)*2.4)] w-full overflow-visible"
      >
        <defs>
          <linearGradient id="screen-glow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-brand)" stopOpacity="0.3" />
            <stop offset="1" stopColor="var(--color-brand)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M2 18 Q50 0 98 18 L98 20 L2 20 Z" fill="url(#screen-glow)" />
        <path
          d="M2 18 Q50 0 98 18"
          fill="none"
          stroke="var(--color-brand)"
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="absolute inset-x-0 bottom-[calc(var(--seat)*0.4)] text-center text-caption text-muted">
        {label}
      </span>
    </div>
  );
}
