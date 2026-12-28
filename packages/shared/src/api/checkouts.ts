/**
 * Checkouts and seat holds (docs/04 §4–§7). A checkout groups one visitor's held seats for one
 * showtime. Its 8 minutes start with the first seat and are never extended. A guest is known by the
 * signed `sc_gid` cookie, a customer by their token; the API sets the cookie, so the web app sends
 * nothing extra.
 *
 * Errors:
 * - SEAT_UNAVAILABLE (409, `seatIds`): someone else holds or booked a seat first; nothing is held
 * - SEAT_LIMIT_REACHED (400, `maxPeople`): more than 10 people; nothing is held
 * - ACTIVE_CHECKOUT_EXISTS (409, `checkoutId`, `showtimeId`): another showtime is held; ask, then
 *   send `replaceExisting: true`
 * - HOLD_EXPIRED (409): the checkout isn't active any more (expired, released or paid)
 * - SALES_CLOSED (409): the showtime has started or was cancelled
 * - NOT_FOUND (404): no such showtime, seat or checkout of this visitor
 */
import { z } from 'zod';

import { MAX_PEOPLE_PER_BOOKING } from '../constants';
import { defineEndpoint } from '../endpoint';
import { checkoutStatusSchema, seatTypeSchema } from '../enums';
import { idSchema, isoDateTimeSchema, priceTndSchema, totalTndSchema } from '../primitives';
import { showtimeDetailSchema } from './catalogue';

const seatIdsSchema = z
  .array(idSchema)
  .min(1)
  .max(MAX_PEOPLE_PER_BOOKING)
  .refine((ids) => new Set(ids).size === ids.length, { error: 'Each seat can be listed once' });

export const checkoutSeatSchema = z.object({
  id: idSchema,
  row: z.string().min(1),
  number: z.number().int().positive(),
  type: seatTypeSchema,
  capacity: z.literal([1, 2]),
  /** Current price; the server recalculates it at payment (docs/04 §9). */
  priceTnd: priceTndSchema,
});
export type CheckoutSeat = z.infer<typeof checkoutSeatSchema>;

export const checkoutSchema = z.object({
  id: idSchema,
  status: checkoutStatusSchema,
  /** Set once, from the database clock, when the first seat was held. */
  expiresAt: isoDateTimeSchema,
  /**
   * Server time when this answer was made. The countdown uses `expiresAt - serverNow`, so a wrong
   * clock on the visitor's device doesn't matter (docs/04 §7).
   */
  serverNow: isoDateTimeSchema,
  showtime: showtimeDetailSchema,
  /** Row then seat number order. Empty once the checkout is released or expired. */
  seats: z.array(checkoutSeatSchema),
  /** A couple seat counts as 2. */
  peopleCount: z.number().int().nonnegative().max(MAX_PEOPLE_PER_BOOKING),
  totalTnd: totalTndSchema,
});
export type Checkout = z.infer<typeof checkoutSchema>;

export const createCheckoutBodySchema = z.object({
  showtimeId: idSchema,
  seatIds: seatIdsSchema,
  /** Release the visitor's checkout for another showtime in the same transaction (S-07). */
  replaceExisting: z.boolean().default(false),
});

/** Holds the first seats and starts the 8 minutes. Answers 201. */
export const createCheckout = defineEndpoint({
  method: 'POST',
  path: '/checkouts',
  body: createCheckoutBodySchema,
  response: checkoutSchema,
});

/** The visitor's active checkout, or null. Used after a reload and by the header's hold chip. */
export const getCurrentCheckout = defineEndpoint({
  method: 'GET',
  path: '/checkouts/current',
  response: z.object({ checkout: checkoutSchema.nullable() }),
});

/** Holds more seats in the same checkout; the timer doesn't change. All or nothing. */
export const addCheckoutSeats = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/seats',
  body: z.object({ seatIds: seatIdsSchema }),
  response: checkoutSchema,
});

/**
 * Releases one seat. When it was the last one, the checkout ends as `released`; the next seat starts
 * a new checkout and a new timer (docs/04 §6).
 */
export const removeCheckoutSeat = defineEndpoint({
  method: 'DELETE',
  path: '/checkouts/:id/seats/:seatId',
  response: checkoutSchema,
});

/** Releases every seat; the checkout ends as `released`. */
export const releaseCheckout = defineEndpoint({
  method: 'DELETE',
  path: '/checkouts/:id',
  response: checkoutSchema,
});

/**
 * Same as releaseCheckout, for `navigator.sendBeacon` when the page closes (a beacon can only POST).
 * Best effort: answers 204 with no body, and expiry frees the seats if it never arrives.
 */
export const releaseCheckoutBeacon = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/release',
  response: z.undefined(),
});
