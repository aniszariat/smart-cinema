/** Real-time events (docs/02 §6, "Real-time events"). Socket.IO in the API, a mock client in development. */
import { z } from 'zod';

import { seatStatusSchema } from './enums';
import { idSchema } from './primitives';

/** Client → server: `showtime:join` and `showtime:leave`. */
export const showtimeRoomSchema = z.object({ showtimeId: idSchema });
export type ShowtimeRoom = z.infer<typeof showtimeRoomSchema>;

/** Server → room `showtime:<id>`: `seats:changed`. */
export const seatsChangedEventSchema = z.object({
  showtimeId: idSchema,
  changes: z.array(z.object({ seatId: idSchema, status: seatStatusSchema })).min(1),
});
export type SeatsChangedEvent = z.infer<typeof seatsChangedEventSchema>;

/** Server → room `holder:<id>`: `checkout:expired`. */
export const checkoutExpiredEventSchema = z.object({ checkoutId: idSchema });
export type CheckoutExpiredEvent = z.infer<typeof checkoutExpiredEventSchema>;

export const REALTIME_EVENTS = {
  showtimeJoin: 'showtime:join',
  showtimeLeave: 'showtime:leave',
  seatsChanged: 'seats:changed',
  checkoutExpired: 'checkout:expired',
} as const;
