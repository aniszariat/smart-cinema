/**
 * Back office: bookings and screening feedback (docs/01 AD-07, AD-09). Super admins, and managers
 * for their own cinema.
 *
 * Staff cancel a booking with a full refund at any time before the show starts; the 3-hour rule is
 * for customers only (BR-04). A checked-in, cancelled or started booking answers CANCELLATION_CLOSED.
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import {
  cancelReasonSchema,
  feedbackReasonSchema,
  feedbackStatusSchema,
  filmFormatSchema,
} from '../../enums';
import { cardBrandSchema } from '../../payment';
import { idSchema, isoDateSchema, isoDateTimeSchema, totalTndSchema } from '../../primitives';
import { bookingSeatSchema } from '../bookings';
import { filmRefSchema, namedRefSchema, pageQuery, pagedSchema } from './common';

/** A confirmed booking that was checked in shows as `checked_in`. */
export const adminBookingStatusSchema = z.enum(['confirmed', 'checked_in', 'cancelled']);
export type AdminBookingStatus = z.infer<typeof adminBookingStatusSchema>;

export const bookingReferenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^SC-[A-Z0-9]{6}$/);

export const adminBookingSummarySchema = z.object({
  id: idSchema,
  reference: z.string().regex(/^SC-[A-Z0-9]{6}$/),
  customer: z.object({ name: z.string(), email: z.string() }),
  film: filmRefSchema,
  cinema: namedRefSchema,
  screen: namedRefSchema,
  showtimeId: idSchema,
  startsAt: isoDateTimeSchema,
  format: filmFormatSchema,
  peopleCount: z.number().int().positive(),
  totalTnd: totalTndSchema,
  status: adminBookingStatusSchema,
  cancelReason: cancelReasonSchema.nullable(),
});
export type AdminBookingSummary = z.infer<typeof adminBookingSummarySchema>;

export const adminBookingListQuerySchema = z.object({
  /** The start of a reference, e.g. `SC-7K`. */
  reference: z.string().trim().toUpperCase().max(9).optional(),
  /** Part of the customer's email. */
  email: z.string().trim().toLowerCase().max(254).optional(),
  showtimeId: idSchema.optional(),
  /** Showtime day in Africa/Tunis. */
  date: isoDateSchema.optional(),
  status: adminBookingStatusSchema.optional(),
  cinemaId: idSchema.optional(),
  ...pageQuery,
});
export type AdminBookingListQuery = z.input<typeof adminBookingListQuerySchema>;

/** By showtime start, then reference. */
export const getAdminBookings = defineEndpoint({
  method: 'GET',
  path: '/admin/bookings',
  query: adminBookingListQuerySchema,
  response: pagedSchema(adminBookingSummarySchema),
});

export const adminBookingSchema = adminBookingSummarySchema.extend({
  /** Row then seat number order. */
  seats: z.array(bookingSeatSchema).min(1),
  createdAt: isoDateTimeSchema,
  /** The simulated card payment; never the full card number. */
  payment: z
    .object({
      brand: cardBrandSchema,
      last4: z.string().regex(/^\d{4}$/),
      paidAt: isoDateTimeSchema,
      refundedAt: isoDateTimeSchema.nullable(),
    })
    .nullable(),
  checkedInAt: isoDateTimeSchema.nullable(),
  /** The door staff member who checked it in. */
  checkedInBy: z.string().nullable(),
  cancelledAt: isoDateTimeSchema.nullable(),
  /** The staff member who cancelled it, or cancelled its showtime; null when the customer did. */
  cancelledBy: z.string().nullable(),
  refundTnd: totalTndSchema.nullable(),
  /** Confirmed, not checked in, and the show hasn't started. */
  canCancel: z.boolean(),
});
export type AdminBooking = z.infer<typeof adminBookingSchema>;

export const getAdminBooking = defineEndpoint({
  method: 'GET',
  path: '/admin/bookings/:id',
  response: adminBookingSchema,
});

/** Refunds in full, puts the seats back on sale and emails the customer. */
export const cancelAdminBooking = defineEndpoint({
  method: 'POST',
  path: '/admin/bookings/:id/cancel',
  response: adminBookingSchema,
});

/* ---------- Screening feedback ---------- */

export const adminFeedbackSchema = z.object({
  id: idSchema,
  score: z.number().int().min(1).max(5),
  reasons: z.array(feedbackReasonSchema),
  comment: z.string().nullable(),
  status: feedbackStatusSchema,
  /** Internal note, never shown to the customer. */
  managerNote: z.string().nullable(),
  /** Who last changed the status or the note, and when. */
  handledBy: z.string().nullable(),
  handledAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  booking: z.object({ id: idSchema, reference: z.string() }),
  /** First name and initial, e.g. "Yasmine T.". */
  customerName: z.string(),
  cinema: namedRefSchema,
  screen: namedRefSchema,
  film: filmRefSchema,
  startsAt: isoDateTimeSchema,
  format: filmFormatSchema,
});
export type AdminFeedback = z.infer<typeof adminFeedbackSchema>;

export const adminFeedbackQuerySchema = z.object({
  cinemaId: idSchema.optional(),
  screenId: idSchema.optional(),
  reason: feedbackReasonSchema.optional(),
  /** Sent on or after this day, and on or before `to` (Africa/Tunis). */
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  status: feedbackStatusSchema.optional(),
  ...pageQuery,
});
export type AdminFeedbackQuery = z.input<typeof adminFeedbackQuerySchema>;

/** Newest first. `counts` follow every filter except the status. */
export const getAdminFeedback = defineEndpoint({
  method: 'GET',
  path: '/admin/feedback',
  query: adminFeedbackQuerySchema,
  response: pagedSchema(adminFeedbackSchema).extend({
    counts: z.object({
      new: z.number().int().nonnegative(),
      acknowledged: z.number().int().nonnegative(),
      resolved: z.number().int().nonnegative(),
      all: z.number().int().nonnegative(),
    }),
  }),
});

export const NOTE_MAX_LENGTH = 1000;

export const updateFeedbackBodySchema = z
  .object({
    status: feedbackStatusSchema.optional(),
    /** Empty clears the note. */
    managerNote: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
  })
  .refine((body) => body.status !== undefined || body.managerNote !== undefined, {
    error: 'Change the status or the note',
  });

export const updateAdminFeedback = defineEndpoint({
  method: 'PATCH',
  path: '/admin/feedback/:id',
  body: updateFeedbackBodySchema,
  response: adminFeedbackSchema,
});
