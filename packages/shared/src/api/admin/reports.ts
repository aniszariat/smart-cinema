/**
 * Back office: reports (docs/01 §5.11, RP-01 to RP-05). Super admins, and managers for their own
 * cinema (their reports are locked to it).
 *
 * - Revenue counts confirmed bookings only; refunded bookings are left out and counted apart.
 * - Occupancy is people booked ÷ capacity per showtime (cancelled showtimes left out), averaged.
 * - Days are in Africa/Tunis; a showtime belongs to the day it starts.
 * - Each report also comes as a CSV file with `?format=csv` (UTF-8, comma-separated, a header row).
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import { feedbackReasonSchema, filmFormatSchema } from '../../enums';
import { idSchema, isoDateSchema, isoDateTimeSchema, totalTndSchema } from '../../primitives';
import { filmRefSchema, namedRefSchema } from './common';

/** Longest period: about a year. */
export const REPORT_MAX_DAYS = 366;

export const reportQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
    cinemaId: idSchema.optional(),
    filmId: idSchema.optional(),
  })
  .refine((query) => query.to >= query.from, { path: ['to'], error: 'Ends before it starts' })
  .refine(
    (query) => (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 < REPORT_MAX_DAYS,
    { path: ['to'], error: 'At most a year' },
  );
export type ReportQuery = z.input<typeof reportQuerySchema>;

const csvQuerySchema = z.object({
  from: isoDateSchema,
  to: isoDateSchema,
  cinemaId: idSchema.optional(),
  filmId: idSchema.optional(),
  format: z.literal('csv'),
});

const people = z.number().int().nonnegative();
/** Between 0 and 1. */
const share = z.number().min(0).max(1);

/* ---------- Revenue (RP-01) ---------- */

export const revenueReportSchema = z.object({
  totalTnd: totalTndSchema,
  /** People in confirmed bookings, a couple seat counting as 2. */
  tickets: people,
  bookings: z.number().int().nonnegative(),
  refunded: z.object({ bookings: z.number().int().nonnegative(), totalTnd: totalTndSchema }),
  /** Most revenue first. */
  byCinema: z.array(
    z.object({ cinema: namedRefSchema, tickets: people, revenueTnd: totalTndSchema }),
  ),
  byFilm: z.array(z.object({ film: filmRefSchema, tickets: people, revenueTnd: totalTndSchema })),
  /** Every day of the period, in order, including days without sales. */
  byDay: z.array(z.object({ date: isoDateSchema, tickets: people, revenueTnd: totalTndSchema })),
});
export type RevenueReport = z.infer<typeof revenueReportSchema>;

export const getRevenueReport = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/revenue',
  query: reportQuerySchema,
  response: revenueReportSchema,
});

export const getRevenueReportCsv = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/revenue',
  query: csvQuerySchema,
  response: z.string(),
  responseType: 'text',
});

/* ---------- Occupancy (RP-02) ---------- */

export const occupancyShowtimeSchema = z.object({
  showtimeId: idSchema,
  film: filmRefSchema,
  cinema: namedRefSchema,
  screen: namedRefSchema,
  format: filmFormatSchema,
  startsAt: isoDateTimeSchema,
  booked: people,
  capacity: z.number().int().positive(),
});
export type OccupancyShowtime = z.infer<typeof occupancyShowtimeSchema>;

export const occupancyRowSchema = z.object({
  id: idSchema,
  /** The cinema's name, the film's title, or "Cinema · Screen". */
  name: z.string(),
  showtimes: z.number().int().positive(),
  average: share,
  fullest: occupancyShowtimeSchema,
});
export type OccupancyRow = z.infer<typeof occupancyRowSchema>;

export const occupancyReportSchema = z.object({
  showtimes: z.number().int().nonnegative(),
  /** Null without showtimes. */
  average: share.nullable(),
  /** Fullest first. */
  byCinema: z.array(occupancyRowSchema),
  byFilm: z.array(occupancyRowSchema),
  byScreen: z.array(occupancyRowSchema),
  /** The 20 fullest showtimes. */
  topShowtimes: z.array(occupancyShowtimeSchema),
});
export type OccupancyReport = z.infer<typeof occupancyReportSchema>;

export const getOccupancyReport = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/occupancy',
  query: reportQuerySchema,
  response: occupancyReportSchema,
});

export const getOccupancyReportCsv = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/occupancy',
  query: csvQuerySchema,
  response: z.string(),
  responseType: 'text',
});

/* ---------- Popular films and formats (RP-03) ---------- */

export const popularReportSchema = z.object({
  /** Most tickets first. */
  films: z.array(z.object({ film: filmRefSchema, tickets: people })),
  /** In the order 2D, 3D, IMAX, 4DX, formats without tickets included. */
  formats: z.array(z.object({ format: filmFormatSchema, tickets: people })),
});
export type PopularReport = z.infer<typeof popularReportSchema>;

export const getPopularReport = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/popular',
  query: reportQuerySchema,
  response: popularReportSchema,
});

export const getPopularReportCsv = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/popular',
  query: csvQuerySchema,
  response: z.string(),
  responseType: 'text',
});

/* ---------- Screening feedback (RP-04) ---------- */

export const feedbackReportSchema = z.object({
  reviews: z.number().int().nonnegative(),
  /** Null without reviews. */
  average: z.number().min(1).max(5).nullable(),
  /** Lowest average first. `reasons` counts complaints by reason, every reason listed. */
  byScreen: z.array(
    z.object({
      cinema: namedRefSchema,
      screen: namedRefSchema,
      reviews: z.number().int().positive(),
      average: z.number().min(1).max(5),
      reasons: z.record(feedbackReasonSchema, z.number().int().nonnegative()),
    }),
  ),
});
export type FeedbackReport = z.infer<typeof feedbackReportSchema>;

export const getFeedbackReport = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/feedback',
  query: reportQuerySchema,
  response: feedbackReportSchema,
});

export const getFeedbackReportCsv = defineEndpoint({
  method: 'GET',
  path: '/admin/reports/feedback',
  query: csvQuerySchema,
  response: z.string(),
  responseType: 'text',
});
