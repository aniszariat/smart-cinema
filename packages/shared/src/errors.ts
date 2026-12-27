/**
 * Error codes and the error response shape (docs/02 §4.3). Every error the API or the mock API
 * returns has a stable code; the web app translates it into a message.
 */
import { z } from 'zod';

/** HTTP status for each error code. */
export const ERROR_STATUS = {
  VALIDATION_FAILED: 400,
  SEAT_LIMIT_REACHED: 400,
  UNAUTHENTICATED: 401,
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
  RATE_LIMITED: 429,
  ASSISTANT_LIMIT_REACHED: 429,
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
