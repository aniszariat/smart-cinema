/**
 * Account forms (docs/01 A-01, A-03; docs/02 §5.4). F1 checks the sign-in and register forms with
 * these rules; F2 adds the endpoints and their answers.
 */
import { z } from 'zod';

import { localeSchema } from '../enums';

export const PASSWORD_MIN_LENGTH = 8;
/** Long enough for any passphrase, short enough that hashing stays cheap. */
export const PASSWORD_MAX_LENGTH = 128;

/** Trimmed and lower-cased, so "Name@Example.com " and "name@example.com" are one account. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Kept exactly as typed: spaces count. */
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const personNameSchema = z.string().trim().min(1).max(60);

export const signInBodySchema = z.object({
  email: emailSchema,
  /** Any length: the rules may have changed since the account was made. */
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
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
