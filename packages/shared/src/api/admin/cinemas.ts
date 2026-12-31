/**
 * Back office: cinemas, screens, seat layouts and price lists (docs/01 AD-01 to AD-03, AD-05).
 *
 * - Cinemas: super admins create and change them; managers read their own cinema.
 * - Screens and seat layouts: super admins, and managers for their own cinema. Saving a layout
 *   creates a new version (docs/03 §3): showtimes created afterwards use it, earlier ones keep
 *   theirs. Cinemas and screens are turned off (`isActive`) rather than deleted, so bookings and
 *   reports keep their history.
 * - Price lists: super admins, and managers for their own cinema. Bookings keep the price they
 *   were paid at (BR-05), so a change applies to new bookings only.
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import { filmFormatSchema, seatTypeSchema } from '../../enums';
import { idSchema, isoDateTimeSchema, slugSchema } from '../../primitives';
import { citySchema, priceSchema } from '../catalogue';
import { namedRefSchema } from './common';

/* ---------- Cinemas and screens ---------- */

export const adminScreenSchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  formats: z.array(filmFormatSchema).min(1),
  isActive: z.boolean(),
  /** People the current layout seats, a couple seat counting as 2; 0 before the first layout. */
  capacity: z.number().int().nonnegative(),
  coupleSeats: z.number().int().nonnegative(),
  /** The version new showtimes use; 0 until a layout is saved (no showtimes can be planned). */
  layoutVersion: z.number().int().nonnegative(),
  layoutSavedAt: isoDateTimeSchema.nullable(),
});
export type AdminScreen = z.infer<typeof adminScreenSchema>;

export const adminCinemaSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  name: z.string().min(1),
  city: citySchema,
  address: z.string(),
  isActive: z.boolean(),
  /** Ads and trailers before the film, added to every showtime's end (BR-06). */
  preshowMinutes: z.number().int().nonnegative(),
  /** Gap kept before the next show on the same screen (BR-07). */
  cleaningMinutes: z.number().int().nonnegative(),
  /** Formats of its active screens, in the order 2D, 3D, IMAX, 4DX. */
  formats: z.array(filmFormatSchema),
  screenCount: z.number().int().nonnegative(),
});
export type AdminCinemaSummary = z.infer<typeof adminCinemaSummarySchema>;

export const adminCinemaSchema = adminCinemaSummarySchema.extend({
  phone: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  /** In name order ("Salle 2" before "Salle 10"). */
  screens: z.array(adminScreenSchema),
  /** The cinema's manager, when one has an account. */
  manager: namedRefSchema.nullable(),
});
export type AdminCinema = z.infer<typeof adminCinemaSchema>;

/** Cinema form (super admins). The slug comes from the name when the cinema is created. */
export const cinemaInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  citySlug: slugSchema,
  address: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(1).max(30),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  preshowMinutes: z.number().int().min(0).max(60),
  cleaningMinutes: z.number().int().min(0).max(120),
  isActive: z.boolean(),
});
export type CinemaInput = z.infer<typeof cinemaInputSchema>;

/** Super admins get every cinema; a manager gets theirs. Cities are listed for the cinema form. */
export const getAdminCinemas = defineEndpoint({
  method: 'GET',
  path: '/admin/cinemas',
  response: z.object({
    cinemas: z.array(adminCinemaSummarySchema),
    cities: z.array(citySchema),
  }),
});

export const getAdminCinema = defineEndpoint({
  method: 'GET',
  path: '/admin/cinemas/:id',
  response: adminCinemaSchema,
});

/** Super admins only. Answers 201. */
export const createCinema = defineEndpoint({
  method: 'POST',
  path: '/admin/cinemas',
  body: cinemaInputSchema,
  response: adminCinemaSchema,
});

/** Super admins only. */
export const updateCinema = defineEndpoint({
  method: 'PUT',
  path: '/admin/cinemas/:id',
  body: cinemaInputSchema,
  response: adminCinemaSchema,
});

export const screenInputSchema = z.object({
  /** Unique within the cinema, e.g. "Salle 9". */
  name: z.string().trim().min(1).max(40),
  formats: z
    .array(filmFormatSchema)
    .min(1)
    .refine((formats) => new Set(formats).size === formats.length, {
      error: 'List each format once',
    }),
  isActive: z.boolean(),
});
export type ScreenInput = z.infer<typeof screenInputSchema>;

/** A new screen has no seats yet: its first layout is saved in the editor. Answers 201. */
export const createScreen = defineEndpoint({
  method: 'POST',
  path: '/admin/cinemas/:id/screens',
  body: screenInputSchema,
  response: adminScreenSchema,
});

export const updateScreen = defineEndpoint({
  method: 'PUT',
  path: '/admin/cinemas/:id/screens/:screenId',
  body: screenInputSchema,
  response: adminScreenSchema,
});

/* ---------- Seat layouts ---------- */

export const LAYOUT_MAX_ROWS = 30;
export const LAYOUT_MAX_COLUMNS = 40;

/** One seat of the editor grid (docs/03 `seats`). A couple seat takes its column and the next. */
export const layoutSeatSchema = z.object({
  /** "A", "B", …; unique per row of seats. */
  row: z.string().trim().min(1).max(3),
  /** Number shown to customers. */
  number: z.number().int().min(1).max(99),
  /** 0 is the front row, nearest the screen. */
  gridRow: z
    .number()
    .int()
    .min(0)
    .max(LAYOUT_MAX_ROWS - 1),
  gridCol: z
    .number()
    .int()
    .min(0)
    .max(LAYOUT_MAX_COLUMNS - 1),
  type: seatTypeSchema,
});
export type LayoutSeat = z.infer<typeof layoutSeatSchema>;

export interface LayoutProblem {
  /** Index in `seats`, or null for the layout as a whole. */
  seat: number | null;
  code: 'outside' | 'overlap' | 'duplicate' | 'empty';
}

/**
 * Problems of a layout before it is saved; the editor shows the same ones. Seats must sit inside
 * the grid, never share a cell (a couple seat covers two), and each row label and seat number pair
 * appears once.
 */
export function layoutProblems(
  rows: number,
  columns: number,
  seats: readonly Pick<LayoutSeat, 'row' | 'number' | 'gridRow' | 'gridCol' | 'type'>[],
): LayoutProblem[] {
  const problems: LayoutProblem[] = [];
  if (seats.length === 0) problems.push({ seat: null, code: 'empty' });
  const cells = new Set<string>();
  const names = new Set<string>();
  seats.forEach((seat, index) => {
    const width = seat.type === 'couple' ? 2 : 1;
    if (seat.gridRow >= rows || seat.gridCol + width > columns) {
      problems.push({ seat: index, code: 'outside' });
      return;
    }
    for (let offset = 0; offset < width; offset++) {
      const cell = `${String(seat.gridRow)}:${String(seat.gridCol + offset)}`;
      if (cells.has(cell)) {
        problems.push({ seat: index, code: 'overlap' });
        return;
      }
      cells.add(cell);
    }
    const name = `${seat.row.trim().toUpperCase()}|${String(seat.number)}`;
    if (names.has(name)) problems.push({ seat: index, code: 'duplicate' });
    names.add(name);
  });
  return problems;
}

export const saveLayoutBodySchema = z
  .object({
    rows: z.number().int().min(1).max(LAYOUT_MAX_ROWS),
    columns: z.number().int().min(1).max(LAYOUT_MAX_COLUMNS),
    seats: z.array(layoutSeatSchema).max(LAYOUT_MAX_ROWS * LAYOUT_MAX_COLUMNS),
  })
  .superRefine((layout, context) => {
    for (const problem of layoutProblems(layout.rows, layout.columns, layout.seats)) {
      context.addIssue({
        code: 'custom',
        path: problem.seat === null ? ['seats'] : ['seats', problem.seat],
        message: problem.code,
      });
    }
  });
export type SaveLayoutBody = z.infer<typeof saveLayoutBodySchema>;

export const layoutVersionSchema = z.object({
  version: z.number().int().positive(),
  savedAt: isoDateTimeSchema,
  /** Who saved it; null for the layouts the cinema started with. */
  savedBy: z.string().nullable(),
  capacity: z.number().int().positive(),
  /** Upcoming scheduled showtimes that still use this version. */
  upcomingShowtimes: z.number().int().nonnegative(),
});
export type LayoutVersion = z.infer<typeof layoutVersionSchema>;

export const screenLayoutSchema = z.object({
  screen: z.object({ id: idSchema, name: z.string().min(1), cinema: namedRefSchema }),
  /** 0 before the first layout. */
  version: z.number().int().nonnegative(),
  rows: z.number().int().nonnegative(),
  columns: z.number().int().nonnegative(),
  /** Row then seat number order. */
  seats: z.array(layoutSeatSchema.extend({ id: idSchema, capacity: z.literal([1, 2]) })),
  /** Newest first. */
  versions: z.array(layoutVersionSchema),
});
export type ScreenLayout = z.infer<typeof screenLayoutSchema>;

export const getScreenLayout = defineEndpoint({
  method: 'GET',
  path: '/admin/screens/:id/layout',
  response: screenLayoutSchema,
});

/** Saves a new version; saved versions never change. Answers with the layout as now saved. */
export const saveScreenLayout = defineEndpoint({
  method: 'PUT',
  path: '/admin/screens/:id/layout',
  body: saveLayoutBodySchema,
  response: screenLayoutSchema,
});

/* ---------- Price lists ---------- */

export const priceListSchema = z.object({
  /** Formats of the cinema's active screens: the list has a standard and a couple price for each. */
  formats: z.array(filmFormatSchema),
  prices: z.array(priceSchema),
});
export type PriceList = z.infer<typeof priceListSchema>;

export const getCinemaPrices = defineEndpoint({
  method: 'GET',
  path: '/admin/cinemas/:id/prices',
  response: priceListSchema,
});

/**
 * Replaces the price list. It must give a whole-dinar price for each seat type of each format in
 * `formats`, once; otherwise VALIDATION_FAILED.
 */
export const updateCinemaPrices = defineEndpoint({
  method: 'PUT',
  path: '/admin/cinemas/:id/prices',
  body: z.object({ prices: z.array(priceSchema).min(1).max(8) }),
  response: priceListSchema,
});
