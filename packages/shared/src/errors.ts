/**
 * Error codes and the error response shape (docs/02 §4.3). Every error the API or the mock API
 * returns has a stable code; the web app translates it into a message.
 */
import { z } from 'zod';

import { idSchema } from './primitives';

/** HTTP status for each error code. */
export const ERROR_STATUS = {
  VALIDATION_FAILED: 400,
  SEAT_LIMIT_REACHED: 400,
  /** A verification or password reset link that is unknown, expired or already used. */
  LINK_INVALID: 400,
  /** Payment is simulated: only the test cards listed on the payment form are accepted (P-03). */
  TEST_CARD_REQUIRED: 400,
  /** The confirmation code is wrong; `attemptsLeft` tries remain (BR-18). */
  PAYMENT_CODE_WRONG: 400,
  UNAUTHENTICATED: 401,
  /** Sign-in failed, or the current password given to change it or delete the account is wrong. */
  INVALID_CREDENTIALS: 401,
  PAYMENT_DECLINED: 402,
  EMAIL_NOT_VERIFIED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SEAT_UNAVAILABLE: 409,
  HOLD_EXPIRED: 409,
  ACTIVE_CHECKOUT_EXISTS: 409,
  PRICE_CHANGED: 409,
  SHOWTIME_OVERLAP: 409,
  SALES_CLOSED: 409,
  CANCELLATION_CLOSED: 409,
  EMAIL_TAKEN: 409,
  ACCOUNT_HAS_UPCOMING_BOOKINGS: 409,
  /** The TMDB film is already in the catalogue; `filmId` names it. */
  FILM_EXISTS: 409,
  /** The staff member already chose a password, so there is no invitation to send again. */
  INVITE_ACCEPTED: 409,
  /** Feedback was already sent for this booking, or the 7 days have passed (BR-13). */
  FEEDBACK_CLOSED: 409,
  /** The code's 5 minutes have passed: ask for a new one. */
  PAYMENT_CODE_EXPIRED: 409,
  /** 3 wrong codes, or no code waiting: the customer enters the card again. */
  PAYMENT_CODE_LOCKED: 409,
  /** 3 codes were sent for this card entry: the customer enters the card again. */
  PAYMENT_CODE_LIMIT: 409,
  RATE_LIMITED: 429,
  ASSISTANT_LIMIT_REACHED: 429,
  /** A new code within 30 seconds of the last one; `retryAfterSeconds` says when. */
  PAYMENT_CODE_TOO_SOON: 429,
  INTERNAL_ERROR: 500,
} as const satisfies Record<string, number>;

export type ErrorCode = keyof typeof ERROR_STATUS;

export const ERROR_CODES = Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]];

export const errorCodeSchema = z.enum(ERROR_CODES);

/** `{ "error": { "code", "message", "details"? } }` */
export const apiErrorSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

export function errorStatus(code: ErrorCode): number {
  return ERROR_STATUS[code];
}

/** Builds an error body; used by the mock API now and by the API from phase B1. */
export function errorBody(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
): ApiErrorBody {
  return { error: details ? { code, message, details } : { code, message } };
}

/*
 * `details` of the errors the web app reads (docs/02 §4.3). Other codes have no details.
 */

/** VALIDATION_FAILED: one entry per invalid field; `path` joins the field names with dots, e.g. `seatIds.0`. */
export const validationDetailsSchema = z.object({
  issues: z.array(z.object({ path: z.string(), message: z.string() })).min(1),
});
export type ValidationDetails = z.infer<typeof validationDetailsSchema>;

/** SEAT_UNAVAILABLE: the requested seats someone else holds or booked first. */
export const seatUnavailableDetailsSchema = z.object({ seatIds: z.array(idSchema).min(1) });

/** SEAT_LIMIT_REACHED: the most people one booking can have. */
export const seatLimitDetailsSchema = z.object({ maxPeople: z.number().int().positive() });

/** ACTIVE_CHECKOUT_EXISTS: the visitor's other checkout, released only with `replaceExisting`. */
export const activeCheckoutDetailsSchema = z.object({ checkoutId: idSchema, showtimeId: idSchema });

/** PRICE_CHANGED: the total the server calculated; the customer checks it and pays again (P-06). */
export const priceChangedDetailsSchema = z.object({ totalTnd: z.number().int().nonnegative() });

/** PAYMENT_CODE_WRONG: tries left before the attempt locks (BR-18). */
export const paymentCodeWrongDetailsSchema = z.object({
  attemptsLeft: z.number().int().positive(),
});

/** PAYMENT_CODE_TOO_SOON: seconds until a new code can be sent. */
export const paymentCodeTooSoonDetailsSchema = z.object({
  retryAfterSeconds: z.number().int().positive(),
});

/** SHOWTIME_OVERLAP: the scheduled showtimes in the way, cleaning time included (BR-07). */
export const showtimeOverlapDetailsSchema = z.object({
  clashes: z
    .array(
      z.object({
        /** The day asked for (Africa/Tunis); for a repeat, each day that clashes is listed. */
        date: z.iso.date(),
        showtimeId: idSchema,
        filmTitle: z.string(),
        startsAt: z.iso.datetime({ offset: true }),
        endsAt: z.iso.datetime({ offset: true }),
        /** End plus the cinema's cleaning minutes: the screen is busy until then. */
        blockedUntil: z.iso.datetime({ offset: true }),
      }),
    )
    .min(1),
});
export type ShowtimeOverlapDetails = z.infer<typeof showtimeOverlapDetailsSchema>;

/** FILM_EXISTS: the catalogue film that was imported from the same TMDB film. */
export const filmExistsDetailsSchema = z.object({ filmId: idSchema });

/** Builds the VALIDATION_FAILED body from a failed Zod parse of a request. */
export function validationErrorBody(error: z.ZodError): ApiErrorBody {
  const issues = error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
  return errorBody('VALIDATION_FAILED', 'The request is not valid.', { issues });
}
