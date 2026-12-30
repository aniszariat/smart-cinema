/**
 * Business constants shared by the web app, the mock API and the API.
 * Values come from docs/01 (business rules) and docs/02 §4.4 (configuration defaults).
 */

/** Interface languages; French is the default and Arabic is right to left (docs/01, docs/06). */
export const LOCALES = ['fr', 'ar', 'en', 'de'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';
/** Missing film translations fall back to English (docs/03 §4). */
export const FALLBACK_CONTENT_LOCALE: Locale = 'en';
export const RTL_LOCALES: readonly Locale[] = ['ar'];

/** Every time is shown in Tunisia's time zone with a 24-hour clock (docs/02 §4.5). */
export const TIME_ZONE = 'Africa/Tunis';

/** Seat hold length. The server reads HOLD_MINUTES (lowered only in tests); this is the default. */
export const HOLD_MINUTES = 8;
/** Countdown warnings, in seconds left (docs/04). */
export const HOLD_WARNING_SECONDS = [120, 60] as const;

/** At most 10 people per booking; a couple seat counts as 2 (S-04). */
export const MAX_PEOPLE_PER_BOOKING = 10;

/** Payment confirmation codes (BR-18): 6 digits, valid 5 minutes, 3 wrong tries. */
export const PAYMENT_CODE_LENGTH = 6;
export const PAYMENT_CODE_MINUTES = 5;
export const PAYMENT_CODE_ATTEMPTS = 3;
/** A new code at most every 30 seconds, and 3 codes per card entry (BR-18). */
export const PAYMENT_CODE_RESEND_SECONDS = 30;
export const PAYMENT_CODES_PER_CARD = 3;
/** A code sent with less than this left on the hold extends it to this, once per checkout (BR-18). */
export const PAYMENT_HOLD_EXTENSION_SECONDS = 120;

/** Customers can cancel up to 3 hours before the start (BR-04). */
export const CANCELLATION_CUTOFF_HOURS = 3;

/** Screening feedback can be given until 7 days after the show ends (BR-13). */
export const FEEDBACK_WINDOW_DAYS = 7;
/** Longest film review and feedback comment (docs/03 §8). */
export const REVIEW_MAX_LENGTH = 1000;

/** How long account links work (docs/02 §5.4). */
export const PASSWORD_RESET_LINK_MINUTES = 60;
export const EMAIL_VERIFICATION_LINK_HOURS = 24;
/** A staff invitation link works once, for 72 hours; "Send again" replaces it. */
export const STAFF_INVITE_LINK_HOURS = 72;

/** Check-in opens 60 minutes before the start and closes 30 minutes after (BR-09). */
export const CHECK_IN_OPENS_MINUTES_BEFORE = 60;
export const CHECK_IN_CLOSES_MINUTES_AFTER = 30;

/** Showtimes are planned and shown for the next 14 days (docs/01 §8). */
export const SHOWTIME_DAYS_AHEAD = 14;

/** A showtime is "almost full" when fewer than 15% of its seats are left (C-04). */
export const ALMOST_FULL_SHARE = 0.15;

/** Assistant messages per day. The server reads AI_*_DAILY_LIMIT; these are the defaults. */
export const AI_GUEST_DAILY_LIMIT = 10;
export const AI_CUSTOMER_DAILY_LIMIT = 50;
/** Longest message a visitor can send, and how many recent messages go with each request (docs/05 §B6). */
export const AI_MESSAGE_MAX_LENGTH = 500;
export const AI_HISTORY_MAX_MESSAGES = 12;

/** Every API route starts with /api (docs/02 §6). */
export const API_PREFIX = '/api';

/**
 * The web app sends the interface language in this header on every request; the API answers with
 * texts in that language (docs/02 §4.5).
 */
export const LANGUAGE_HEADER = 'Accept-Language';

/**
 * The refresh and sign-out endpoints accept only requests with this header, on top of the
 * SameSite cookie (docs/02 §5.1): browsers never add it to a request from another site.
 */
export const CSRF_HEADER = 'X-Requested-With';
export const CSRF_HEADER_VALUE = 'smart-cinema';

/** A UUID the browser makes for each payment attempt, so a retry never pays twice (docs/04 §9). */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export function isRtl(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
