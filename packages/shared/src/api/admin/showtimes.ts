/**
 * Back office: the showtime planner (docs/01 AD-06). Super admins, and managers for their own cinema.
 *
 * - The end time is the start plus the film's runtime plus the cinema's pre-show minutes (BR-06);
 *   the screen is busy until the end plus the cleaning minutes (BR-07).
 * - A new showtime that overlaps a scheduled one on the same screen, cleaning included, answers
 *   409 SHOWTIME_OVERLAP naming the showtimes in the way. A repeat is all or nothing: every day is
 *   checked first, and the days that clash are listed before anything is saved.
 * - The format must be one the screen shows, the screen must have a seat layout, and the start must
 *   be in the future and within the coming year; otherwise VALIDATION_FAILED.
 * - Showtimes are cancelled, never edited or deleted, so tickets already sold stay true. Cancelling
 *   cancels and refunds every booking (cancel reason `showtime_cancelled`), emails each customer
 *   and releases the seats being held (docs/04 §11); it is possible until the showtime starts,
 *   otherwise CANCELLATION_CLOSED.
 * - Blocking seats (a broken seat, for example) is possible until the showtime starts, otherwise
 *   SALES_CLOSED; a booked or held seat can't be blocked (SEAT_UNAVAILABLE with its id). Customers
 *   see the change live (`seats:changed`).
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import {
  filmFormatSchema,
  seatStatusSchema,
  seatTypeSchema,
  showtimeStatusSchema,
} from '../../enums';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  languageCodeSchema,
  totalTndSchema,
} from '../../primitives';
import { versionSchema } from '../catalogue';
import { filmRefSchema, namedRefSchema } from './common';

export const adminShowtimeSchema = z.object({
  id: idSchema,
  film: filmRefSchema.extend({ runtimeMinutes: z.number().int().positive() }),
  cinema: namedRefSchema,
  screen: namedRefSchema,
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  /** End plus cleaning: the screen is busy until then. */
  blockedUntil: isoDateTimeSchema,
  format: filmFormatSchema,
  audioLanguage: languageCodeSchema,
  subtitleLanguage: languageCodeSchema.nullable(),
  version: versionSchema,
  status: showtimeStatusSchema,
  /** People booked (confirmed bookings), a couple seat counting as 2. */
  bookedPeople: z.number().int().nonnegative(),
  capacity: z.number().int().positive(),
  layoutVersion: z.number().int().positive(),
});
export type AdminShowtime = z.infer<typeof adminShowtimeSchema>;

export const plannerScreenSchema = namedRefSchema.extend({
  formats: z.array(filmFormatSchema).min(1),
  /** 0 when the screen has no seat layout yet: nothing can be planned on it. */
  layoutVersion: z.number().int().nonnegative(),
  capacity: z.number().int().nonnegative(),
});

export const plannerCinemaSchema = namedRefSchema.extend({
  preshowMinutes: z.number().int().nonnegative(),
  cleaningMinutes: z.number().int().nonnegative(),
  /** Active screens, in name order. */
  screens: z.array(plannerScreenSchema),
});
export type PlannerCinema = z.infer<typeof plannerCinemaSchema>;

export const plannerQuerySchema = z.object({
  /** Day in Africa/Tunis. */
  date: isoDateSchema,
  /** One cinema; without it, every cinema in scope (all of them for a super admin). */
  cinemaId: idSchema.optional(),
});

/** The day's showtimes, cancelled ones included, in start order. */
export const getPlanner = defineEndpoint({
  method: 'GET',
  path: '/admin/showtimes',
  query: plannerQuerySchema,
  response: z.object({
    date: isoDateSchema,
    cinemas: z.array(plannerCinemaSchema),
    showtimes: z.array(adminShowtimeSchema),
  }),
});

const showtimeFields = {
  filmId: idSchema,
  screenId: idSchema,
  format: filmFormatSchema,
  /** The film's original language for VO, `fr` for the French-dubbed version. */
  audioLanguage: languageCodeSchema,
  /** `fr` for VOSTFR; null without subtitles. */
  subtitleLanguage: languageCodeSchema.nullable(),
};

export const createShowtimeBodySchema = z.object({
  ...showtimeFields,
  startsAt: isoDateTimeSchema,
});
export type CreateShowtimeBody = z.infer<typeof createShowtimeBodySchema>;

/** Answers 201 with the new showtime. */
export const createShowtime = defineEndpoint({
  method: 'POST',
  path: '/admin/showtimes',
  body: createShowtimeBodySchema,
  response: adminShowtimeSchema,
});

/** Longest repeat: 5 weeks. */
export const BULK_MAX_DAYS = 35;

export const bulkShowtimesBodySchema = z
  .object({
    ...showtimeFields,
    /** Start time in Africa/Tunis, on a 24-hour clock. */
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    from: isoDateSchema,
    to: isoDateSchema,
    /** Days of the week to repeat on: 0 is Sunday, 1 Monday … 6 Saturday. */
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, { error: 'List each day once' }),
  })
  .refine((body) => body.to >= body.from, { path: ['to'], error: 'Ends before it starts' })
  .refine((body) => (Date.parse(body.to) - Date.parse(body.from)) / 86_400_000 < BULK_MAX_DAYS, {
    path: ['to'],
    error: 'At most 35 days',
  });
export type BulkShowtimesBody = z.infer<typeof bulkShowtimesBodySchema>;

/** Creates the showtime on each chosen weekday of the range. Answers 201, in start order. */
export const createShowtimesBulk = defineEndpoint({
  method: 'POST',
  path: '/admin/showtimes/bulk',
  body: bulkShowtimesBodySchema,
  response: z.object({ showtimes: z.array(adminShowtimeSchema).min(1) }),
});

export const adminSeatSchema = z.object({
  id: idSchema,
  row: z.string().min(1),
  number: z.number().int().positive(),
  gridRow: z.number().int().nonnegative(),
  gridCol: z.number().int().nonnegative(),
  type: seatTypeSchema,
  capacity: z.literal([1, 2]),
  status: seatStatusSchema,
});
export type AdminSeat = z.infer<typeof adminSeatSchema>;

export const adminShowtimeDetailSchema = adminShowtimeSchema.extend({
  /** People in seats held right now. */
  heldPeople: z.number().int().nonnegative(),
  blockedSeats: z.number().int().nonnegative(),
  /** Confirmed bookings, and what they paid. */
  bookings: z.number().int().nonnegative(),
  revenueTnd: totalTndSchema,
  seatMap: z.object({
    rows: z.number().int().positive(),
    columns: z.number().int().positive(),
    seats: z.array(adminSeatSchema),
  }),
  /** Scheduled and not started yet. */
  canCancel: z.boolean(),
  /** Seats can be blocked and freed: scheduled and not started yet. */
  canBlockSeats: z.boolean(),
  cancelledAt: isoDateTimeSchema.nullable(),
  cancelledBy: z.string().nullable(),
  /** Bookings refunded when it was cancelled. */
  refundedBookings: z.number().int().nonnegative(),
});
export type AdminShowtimeDetail = z.infer<typeof adminShowtimeDetailSchema>;

export const getAdminShowtime = defineEndpoint({
  method: 'GET',
  path: '/admin/showtimes/:id',
  response: adminShowtimeDetailSchema,
});

export const cancelShowtime = defineEndpoint({
  method: 'POST',
  path: '/admin/showtimes/:id/cancel',
  response: adminShowtimeDetailSchema,
});

/** The full set of blocked seats: seats left out are freed. */
export const setBlockedSeats = defineEndpoint({
  method: 'PUT',
  path: '/admin/showtimes/:id/blocked-seats',
  body: z.object({ seatIds: z.array(idSchema).max(1200) }),
  response: adminShowtimeDetailSchema,
});
