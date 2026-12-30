/**
 * The signed-in customer's account (docs/01 A-02, A-06) and their film activity. Every endpoint needs
 * the access token.
 *
 * Errors:
 * - UNAUTHENTICATED (401): no token or an expired one; the web app refreshes once and retries
 * - INVALID_CREDENTIALS (401): the current password given is wrong
 * - ACCOUNT_HAS_UPCOMING_BOOKINGS (409): deleting while a booking is upcoming
 * - VALIDATION_FAILED (400, path `phone`): payment codes by SMS without a mobile number (A-07)
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { codeChannelSchema, localeSchema } from '../enums';
import { tunisianMobileSchema } from '../payment';
import { idSchema, slugSchema } from '../primitives';
import {
  currentPasswordSchema,
  meSchema,
  passwordSchema,
  personNameSchema,
  themeSchema,
} from './auth';

export const getMe = defineEndpoint({ method: 'GET', path: '/me', response: meSchema });

/**
 * Any of the fields; the others stay as they are. `phone: null` removes the number. Codes by SMS
 * need a number, given here or already saved (the server checks the result).
 */
export const updateMeBodySchema = z
  .object({
    firstName: personNameSchema,
    lastName: personNameSchema,
    language: localeSchema,
    theme: themeSchema,
    phone: tunisianMobileSchema.nullable(),
    paymentCodeChannel: codeChannelSchema,
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { error: 'Change at least one field' })
  .refine((body) => !(body.paymentCodeChannel === 'sms' && body.phone === null), {
    error: 'Payment codes by SMS need a mobile number',
    path: ['phone'],
  });

export const updateMe = defineEndpoint({
  method: 'PATCH',
  path: '/me',
  body: updateMeBodySchema,
  response: meSchema,
});

/**
 * Anonymizes the account and signs it out everywhere; bookings stay for the reports (docs/03 §6).
 * Answers 204.
 */
export const deleteMe = defineEndpoint({
  method: 'DELETE',
  path: '/me',
  body: z.object({ password: currentPasswordSchema }),
  response: z.undefined(),
});

/** Replaces the favourite genres; an empty list clears them. */
export const setFavouriteGenres = defineEndpoint({
  method: 'PUT',
  path: '/me/genres',
  body: z.object({
    genres: z
      .array(slugSchema)
      .max(30)
      .refine((slugs) => new Set(slugs).size === slugs.length, { error: 'Each genre once' }),
  }),
  response: meSchema,
});

/** Signs out the customer's other sessions; this one stays signed in. Answers 204. */
export const changePassword = defineEndpoint({
  method: 'POST',
  path: '/me/password',
  body: z.object({ currentPassword: currentPasswordSchema, newPassword: passwordSchema }),
  response: z.undefined(),
});

export const myRatingSchema = z.object({
  filmId: idSchema,
  stars: z.number().int().min(1).max(5),
  review: z.string().nullable(),
});
export type MyRating = z.infer<typeof myRatingSchema>;

/**
 * What the customer did with films, in one small answer: the watchlist badges, the film page's
 * watchlist button and rating, and the "Rate the film" buttons read it.
 */
export const myFilmsSchema = z.object({
  watchlist: z.array(idSchema),
  ratings: z.array(myRatingSchema),
  /** Films the customer can rate: a booking that isn't cancelled and whose showtime has ended (BR-12). */
  watched: z.array(idSchema),
});
export type MyFilms = z.infer<typeof myFilmsSchema>;

export const getMyFilms = defineEndpoint({
  method: 'GET',
  path: '/me/films',
  response: myFilmsSchema,
});
