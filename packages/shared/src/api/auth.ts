/**
 * Accounts and sessions (docs/01 A-01 to A-05; docs/02 §5). F1 checks the sign-in and register forms
 * with these rules; F2 adds the endpoints.
 *
 * Sessions: sign-in and registration answer an access token (kept in memory by the web app) and set
 * the refresh token in an httpOnly cookie limited to `/api/auth`. On a page load the web app calls
 * refresh to get a new access token. Refresh and sign-out need the CSRF header.
 *
 * Errors:
 * - INVALID_CREDENTIALS (401): one answer for every sign-in failure, so nobody learns which emails
 *   have accounts
 * - EMAIL_TAKEN (409): registering with an email that already has an account
 * - UNAUTHENTICATED (401): refresh without a valid refresh cookie
 * - LINK_INVALID (400): a verification or reset link that is unknown, expired or already used
 * - RATE_LIMITED (429)
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { codeChannelSchema, localeSchema, userRoleSchema } from '../enums';
import { tunisianMobileSchema } from '../payment';
import { idSchema, slugSchema } from '../primitives';

export const PASSWORD_MIN_LENGTH = 8;
/** Long enough for any passphrase, short enough that hashing stays cheap. */
export const PASSWORD_MAX_LENGTH = 128;

/** Trimmed and lower-cased, so "Name@Example.com " and "name@example.com" are one account. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Kept exactly as typed: spaces count. */
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

/** A password the customer already has: any length, since the rules may have changed since. */
export const currentPasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);

export const personNameSchema = z.string().trim().min(1).max(60);

export const themeSchema = z.enum(['dark', 'light']);
export type Theme = z.infer<typeof themeSchema>;

export const signInBodySchema = z.object({
  email: emailSchema,
  password: currentPasswordSchema,
});
export type SignInBody = z.infer<typeof signInBodySchema>;

export const registerBodySchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  password: passwordSchema,
  /** The interface language when they registered; used for emails. */
  language: localeSchema,
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

/** The signed-in person (docs/01 A-06). */
export const meSchema = z.object({
  id: idSchema,
  email: z.email(),
  firstName: z.string(),
  lastName: z.string(),
  role: userRoleSchema,
  /**
   * The cinema of a cinema manager or door staff member, whose back office and scanner are limited
   * to it (docs/02 §5.3); null for customers and super admins.
   */
  cinema: z.object({ id: idSchema, name: z.string().min(1) }).nullable(),
  /** Language of their emails; the interface language follows the URL. */
  language: localeSchema,
  theme: themeSchema,
  emailVerified: z.boolean(),
  /** Genre slugs, for recommendations (A-02). */
  favouriteGenres: z.array(slugSchema),
  /** Tunisian mobile in E.164, used only for payment codes (A-07); null when not given. */
  phone: tunisianMobileSchema.nullable(),
  /** Where payment codes go; `sms` only with a phone (docs/03). */
  paymentCodeChannel: codeChannelSchema,
});
export type Me = z.infer<typeof meSchema>;

export const sessionSchema = z.object({
  /** JWT valid for 15 minutes; sent as `Authorization: Bearer …`. Never stored by the web app. */
  accessToken: z.string().min(1),
  user: meSchema,
});
export type Session = z.infer<typeof sessionSchema>;

/** Creates the account, signs it in and sends the welcome email with the verification link. Answers 201. */
export const register = defineEndpoint({
  method: 'POST',
  path: '/auth/register',
  body: registerBodySchema,
  response: sessionSchema,
});

export const signIn = defineEndpoint({
  method: 'POST',
  path: '/auth/login',
  body: signInBodySchema,
  response: sessionSchema,
});

/** A new access token from the refresh cookie, which is replaced at the same time. Needs the CSRF header. */
export const refreshSession = defineEndpoint({
  method: 'POST',
  path: '/auth/refresh',
  response: sessionSchema,
});

/** Revokes the refresh token's family and clears the cookie. Needs the CSRF header. Answers 204. */
export const signOut = defineEndpoint({
  method: 'POST',
  path: '/auth/logout',
  response: z.undefined(),
});

/** The token from the link in the email. Answers 204; the link then stops working. */
export const verifyEmail = defineEndpoint({
  method: 'POST',
  path: '/auth/verify-email',
  body: z.object({ token: z.string().min(1).max(200) }),
  response: z.undefined(),
});

/** Signed in: sends a fresh verification link (24 hours). Answers 204. */
export const resendVerification = defineEndpoint({
  method: 'POST',
  path: '/auth/resend-verification',
  response: z.undefined(),
});

/** Sends a reset link (60 minutes) when the email has an account. Always answers 204, the same way. */
export const forgotPassword = defineEndpoint({
  method: 'POST',
  path: '/auth/forgot-password',
  body: z.object({ email: emailSchema }),
  response: z.undefined(),
});

/**
 * Sets the new password and signs out every session. Answers 204. Also takes a staff invitation
 * token (72 hours, once): the invited person chooses their first password here (docs/02 §5.4).
 */
export const resetPassword = defineEndpoint({
  method: 'POST',
  path: '/auth/reset-password',
  body: z.object({ token: z.string().min(1).max(200), password: passwordSchema }),
  response: z.undefined(),
});
