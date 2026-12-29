/** How seats look, shared by the seat map and its legend (docs/06 §2). */
import type { SeatMapStatus } from '@smart-cinema/shared';

/** Colours of each state (docs/06 §2), shared with the legend. */
export const SEAT_COLOURS: Record<SeatMapStatus, string> = {
  available: 'border-seat-available bg-transparent',
  mine: 'border-seat-selected bg-seat-selected text-white',
  held: 'border-seat-held bg-seat-held text-seat-held-ink',
  booked: 'border-seat-booked bg-seat-booked text-seat-booked-ink',
  blocked: 'border-seat-booked bg-seat-booked text-seat-booked-ink',
};

/** The extra cue that never leaves a state to colour alone (docs/06 §2). */
export const SEAT_ICON: Partial<Record<SeatMapStatus, 'check' | 'lock' | 'close'>> = {
  mine: 'check',
  held: 'lock',
  blocked: 'close',
};

/** Shape of a seat: rounded back, flatter front. */
export const seatShape =
  'relative grid place-items-center border-[1.5px] p-0 rounded-[calc(var(--seat)*0.32)_calc(var(--seat)*0.32)_calc(var(--seat)*0.16)_calc(var(--seat)*0.16)]';

/** The divider that shows a free couple seat is two places. */
export const coupleDivider =
  'after:absolute after:inset-y-[22%] after:start-1/2 after:border-s-[1.5px] after:border-seat-available after:opacity-60';
