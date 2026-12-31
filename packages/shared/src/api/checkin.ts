/**
 * Check-in at the door (docs/04 §11; docs/01 D-01 to D-03). Door staff and cinema managers for
 * their own cinema, super admins for every cinema (docs/01 §3); customers answer FORBIDDEN.
 *
 * A scan always answers 200 with the result the scanner shows, because every outcome is a normal
 * thing to happen at the door. A ticket is valid once (BR-10), from 60 minutes before the start to
 * 30 minutes after it (BR-09); the check-in is one conditional update, so two scans of the same
 * ticket can't both be valid. One QR code covers the whole booking (T-04).
 *
 * Lookup finds a booking of the staff member's cinema by reference, for a ticket that won't scan;
 * another cinema's booking (for a manager or door staff) or an unknown reference answers NOT_FOUND.
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { cancelReasonSchema, seatTypeSchema } from '../enums';
import { idSchema, isoDateTimeSchema } from '../primitives';
import { bookingReferenceSchema } from './admin/bookings';

export const checkinBookingSchema = z.object({
  id: idSchema,
  reference: z.string(),
  film: z.object({ title: z.string().min(1) }),
  screen: z.object({ name: z.string().min(1) }),
  startsAt: isoDateTimeSchema,
  /** Row then seat number order. */
  seats: z.array(
    z.object({ row: z.string(), number: z.number().int().positive(), type: seatTypeSchema }),
  ),
  peopleCount: z.number().int().positive(),
});
export type CheckinBooking = z.infer<typeof checkinBookingSchema>;

const valid = z.object({
  result: z.literal('valid'),
  booking: checkinBookingSchema,
  checkedInAt: isoDateTimeSchema,
});
const alreadyUsed = z.object({
  result: z.literal('already_used'),
  booking: checkinBookingSchema,
  checkedInAt: isoDateTimeSchema,
  /** The staff member who checked it in. */
  checkedInBy: z.string().nullable(),
});
const cancelled = z.object({
  result: z.literal('cancelled'),
  booking: checkinBookingSchema,
  cancelledAt: isoDateTimeSchema,
  cancelReason: cancelReasonSchema,
});
const wrongCinema = z.object({
  result: z.literal('wrong_cinema'),
  reference: z.string(),
  /** The cinema the ticket is for. */
  cinema: z.object({ name: z.string().min(1) }),
});
const tooEarly = z.object({
  result: z.literal('too_early'),
  booking: checkinBookingSchema,
  opensAt: isoDateTimeSchema,
});
const tooLate = z.object({
  result: z.literal('too_late'),
  booking: checkinBookingSchema,
  closedAt: isoDateTimeSchema,
});
/** Not a Smart Cinema ticket code. */
const unknown = z.object({ result: z.literal('unknown') });

export const scanResultSchema = z.discriminatedUnion('result', [
  valid,
  alreadyUsed,
  cancelled,
  wrongCinema,
  tooEarly,
  tooLate,
  unknown,
]);
export type ScanResult = z.infer<typeof scanResultSchema>;
export type ScanResultKind = ScanResult['result'];

/** The code read from the QR code; checks the ticket in when it is valid. */
export const scanTicket = defineEndpoint({
  method: 'POST',
  path: '/checkin/scan',
  body: z.object({ code: z.string().trim().min(1).max(512) }),
  response: scanResultSchema,
});

/** What checking the booking in now would give, without doing it: `ready` means it would be valid. */
export const lookupOutcomeSchema = z.discriminatedUnion('result', [
  z.object({ result: z.literal('ready'), booking: checkinBookingSchema }),
  alreadyUsed,
  cancelled,
  tooEarly,
  tooLate,
]);
export type LookupOutcome = z.infer<typeof lookupOutcomeSchema>;

export const lookupBooking = defineEndpoint({
  method: 'GET',
  path: '/checkin/lookup',
  query: z.object({ reference: bookingReferenceSchema }),
  response: lookupOutcomeSchema,
});

/** Checks in a booking found by lookup; answers like a scan. */
export const checkInBooking = defineEndpoint({
  method: 'POST',
  path: '/checkin/bookings/:id',
  response: scanResultSchema,
});
