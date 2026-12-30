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
 *
 * Claim and payment (signed-in customers, docs/04 §8–§9) also answer:
 * - UNAUTHENTICATED (401)
 * - EMAIL_NOT_VERIFIED (403): a later booking before the email is confirmed (BR-11); seats stay held
 * - PRICE_CHANGED (409, `totalTnd`): prices changed during the hold; the customer checks the new
 *   total and pays again (P-06)
 * - TEST_CARD_REQUIRED (400): not one of the test cards (P-03)
 * - PAYMENT_DECLINED (402): the simulated card was declined; seats stay held
 * - PAYMENT_CODE_WRONG (400, `attemptsLeft`), PAYMENT_CODE_EXPIRED (409), PAYMENT_CODE_LOCKED (409),
 *   PAYMENT_CODE_LIMIT (409), PAYMENT_CODE_TOO_SOON (429, `retryAfterSeconds`): the code rules of
 *   BR-18
 */
import { z } from 'zod';

import { MAX_PEOPLE_PER_BOOKING } from '../constants';
import { defineEndpoint } from '../endpoint';
import { checkoutStatusSchema, codeChannelSchema, seatTypeSchema } from '../enums';
import { cardBrandSchema, paymentCardSchema, paymentCodeSchema } from '../payment';
import { idSchema, isoDateTimeSchema, priceTndSchema, totalTndSchema } from '../primitives';
import { bookingSchema } from './bookings';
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
  /** PAYMENT_SIMULATE_FAILURES is on: the declined test card is accepted and listed on the form. */
  canSimulateDecline: z.boolean(),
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

/**
 * Moves the guest's checkout to the signed-in customer (docs/04 §8). The timer doesn't change; the
 * customer's other active checkout, if any, is released. Claiming one's own checkout succeeds.
 */
export const claimCheckout = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/claim',
  response: checkoutSchema,
});

export const startPaymentBodySchema = z.object({
  /** Digits only; checked against the test cards after its format (P-03). */
  card: paymentCardSchema,
  /** The total the customer saw; a different server total answers PRICE_CHANGED. */
  expectedTotalTnd: totalTndSchema,
});

/** The confirmation code waiting for the customer (P-07, BR-18). */
export const paymentChallengeSchema = z.object({
  id: idSchema,
  channel: codeChannelSchema,
  /** Masked: `y•••••@example.com` or `+216 •• ••• 456`. */
  sentTo: z.string().min(1),
  /** The current code stops working then. */
  codeExpiresAt: isoDateTimeSchema,
  /** A new code can be asked for from then on (30 seconds after the last). */
  resendAt: isoDateTimeSchema,
  /** New codes still allowed for this card entry (3 codes in all). */
  codesLeft: z.number().int().nonnegative(),
  card: z.object({ brand: cardBrandSchema, last4: z.string().regex(/^\d{4}$/) }),
  totalTnd: totalTndSchema,
});
export type PaymentChallenge = z.infer<typeof paymentChallengeSchema>;

export const paymentChallengeAnswerSchema = z.object({
  challenge: paymentChallengeSchema,
  /** The checkout as it is now; `expiresAt` moves when the hold was extended. */
  checkout: checkoutSchema,
  /** The hold was just extended to 2 minutes so the customer has time to type the code (BR-18). */
  holdExtended: z.boolean(),
});
export type PaymentChallengeAnswer = z.infer<typeof paymentChallengeAnswerSchema>;

/**
 * Payment step 1 (docs/04 §9): checks the checkout and the card, then sends a 6-digit code by email
 * or SMS, as the account says (A-07). A pending code from an earlier card entry stops working.
 */
export const startPayment = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/payment',
  body: startPaymentBodySchema,
  response: paymentChallengeAnswerSchema,
});

/** A new code in place of the last one; `channel: 'email'` sends an SMS code by email instead. */
export const resendPaymentCode = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/payment/code',
  body: z.object({ channel: z.literal('email').optional() }),
  response: paymentChallengeAnswerSchema,
});

/**
 * Payment step 2; needs the `Idempotency-Key` header, a new UUID per attempt. Creates the booking
 * and answers it with 201. Repeating a request with the same key answers the same booking (P-04).
 */
export const confirmPayment = defineEndpoint({
  method: 'POST',
  path: '/checkouts/:id/payment/confirm',
  body: z.object({ code: paymentCodeSchema }),
  response: bookingSchema,
});
