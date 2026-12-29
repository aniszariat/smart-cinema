/**
 * Bookings and tickets (docs/04 §9–§10; docs/01 B-xx, T-xx). Signed-in customers see only their own.
 * Times and permissions come from the server: `upcoming`, `canCancel` and `feedbackOpen` are
 * worked out with the server's clock, so the web app never decides them from the device's clock.
 *
 * Errors:
 * - CANCELLATION_CLOSED (409): less than 3 hours before the start, checked in, or already cancelled
 * - NOT_FOUND (404): no such booking of this customer
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { bookingStatusSchema, cancelReasonSchema, seatTypeSchema } from '../enums';
import { idSchema, isoDateTimeSchema, priceTndSchema, totalTndSchema } from '../primitives';
import { cinemaRefSchema, filmSummarySchema, showtimeSchema } from './catalogue';
import { feedbackSchema } from './engagement';

export const bookingSeatSchema = z.object({
  id: idSchema,
  row: z.string().min(1),
  number: z.number().int().positive(),
  type: seatTypeSchema,
  capacity: z.literal([1, 2]),
  /** Price paid for this seat (booking_seats.price_tnd). */
  priceTnd: priceTndSchema,
});
export type BookingSeat = z.infer<typeof bookingSeatSchema>;

export const bookingSchema = z.object({
  id: idSchema,
  /** Short and readable, e.g. SC-7KQ4M2. */
  reference: z.string().regex(/^SC-[A-Z0-9]{6}$/),
  /** The secret the QR code holds; door staff scan it (BR-09, BR-10). */
  ticketCode: z.string().min(16),
  status: bookingStatusSchema,
  createdAt: isoDateTimeSchema,
  showtime: showtimeSchema.extend({ film: filmSummarySchema, cinema: cinemaRefSchema }),
  /** Row then seat number order. */
  seats: z.array(bookingSeatSchema).min(1),
  peopleCount: z.number().int().positive(),
  totalTnd: totalTndSchema,
  checkedInAt: isoDateTimeSchema.nullable(),
  cancelledAt: isoDateTimeSchema.nullable(),
  cancelReason: cancelReasonSchema.nullable(),
  /** Simulated refund; set when cancelled. */
  refundTnd: totalTndSchema.nullable(),
  /** Confirmed and the showtime hasn't ended: listed under "Upcoming". */
  upcoming: z.boolean(),
  /** Start minus 3 hours (BR-04). */
  cancelUntil: isoDateTimeSchema,
  canCancel: z.boolean(),
  /** Show end plus 7 days (BR-13). */
  feedbackUntil: isoDateTimeSchema,
  /** Confirmed, the show has ended, no feedback yet and within the 7 days. */
  feedbackOpen: z.boolean(),
  feedback: feedbackSchema.nullable(),
});
export type Booking = z.infer<typeof bookingSchema>;

/** Every booking of the customer, upcoming ones first by start time, then the rest newest first. */
export const getBookings = defineEndpoint({
  method: 'GET',
  path: '/bookings',
  response: z.object({ bookings: z.array(bookingSchema) }),
});

export const getBooking = defineEndpoint({
  method: 'GET',
  path: '/bookings/:id',
  response: bookingSchema,
});

/** Cancels with a full simulated refund and frees the seats (docs/04 §10). */
export const cancelBooking = defineEndpoint({
  method: 'POST',
  path: '/bookings/:id/cancel',
  response: bookingSchema,
});

/** An iCalendar event for the showtime (text/calendar), for "Add to calendar". */
export const getBookingCalendar = defineEndpoint({
  method: 'GET',
  path: '/bookings/:id/calendar.ics',
  response: z.string().startsWith('BEGIN:VCALENDAR'),
  responseType: 'text',
});
