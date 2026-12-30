/**
 * Customer area (docs/02 §5–§6): registration, sign-in and sessions, the account, claiming and paying
 * a checkout, bookings and tickets, ratings, watchlist and screening feedback. Requests are
 * validated with the contract's schemas and answers are checked against it, as in the guest area.
 *
 * Sessions follow docs/02 §5: a short-lived access token in the Authorization header, and a refresh
 * token the browser keeps (the mock's saved state plays the httpOnly cookie). Refresh and sign-out
 * need the CSRF header.
 */
import {
  addToWatchlist,
  cancelBooking,
  changePassword,
  claimCheckout,
  confirmPayment,
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  deleteMe,
  forgotPassword,
  getBooking,
  getBookingCalendar,
  getBookings,
  getMe,
  getMyFilms,
  getWatchlist,
  IDEMPOTENCY_HEADER,
  idSchema,
  rateFilm,
  refreshSession,
  register,
  removeFromWatchlist,
  removeRating,
  resendPaymentCode,
  resendVerification,
  resetPassword,
  sendFeedback,
  setFavouriteGenres,
  signIn,
  signOut,
  startPayment,
  updateMe,
  verifyEmail,
} from '@smart-cinema/shared';
import { http, HttpResponse, type HttpHandler } from 'msw';

import { mockPath, respond } from '../contract';
import { MockApiError } from '../server/errors';
import type { MockServer } from '../server/MockServer';
import { body, localeOf, noContent, param, parseValue, run } from './requests';

function bearer(request: Request): string | null {
  return /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
}

/** Refresh and sign-out change state from a cookie alone, so they need the CSRF header. */
function assertCsrf(request: Request): void {
  if (request.headers.get(CSRF_HEADER) !== CSRF_HEADER_VALUE) {
    throw new MockApiError('FORBIDDEN', 'This request is missing its CSRF header.');
  }
}

export function createCustomerHandlers(server: MockServer): HttpHandler[] {
  const customer = (request: Request) => server.customer(request.headers.get('Authorization'));
  // Their own account: staff members use these too.
  const signedIn = (request: Request) => server.signedIn(request.headers.get('Authorization'));

  return [
    /* ---------- Sessions ---------- */
    http.post(mockPath(register), ({ request }) =>
      run(async () =>
        respond(register, await server.register(await body(register, request)), { status: 201 }),
      ),
    ),
    http.post(mockPath(signIn), ({ request }) =>
      run(async () => {
        const { email, password } = await body(signIn, request);
        return respond(signIn, await server.signIn(email, password));
      }),
    ),
    http.post(mockPath(refreshSession), ({ request }) =>
      run(() => {
        assertCsrf(request);
        return respond(refreshSession, server.refreshSession());
      }),
    ),
    http.post(mockPath(signOut), ({ request }) =>
      run(() => {
        assertCsrf(request);
        server.accounts.signOut(bearer(request));
        return noContent();
      }),
    ),

    /* ---------- Email links ---------- */
    http.post(mockPath(verifyEmail), ({ request }) =>
      run(async () => {
        server.accounts.verifyEmail((await body(verifyEmail, request)).token);
        return noContent();
      }),
    ),
    http.post(mockPath(resendVerification), ({ request }) =>
      run(() => {
        server.accounts.resendVerification(signedIn(request));
        return noContent();
      }),
    ),
    http.post(mockPath(forgotPassword), ({ request }) =>
      run(async () => {
        server.accounts.forgotPassword((await body(forgotPassword, request)).email);
        return noContent();
      }),
    ),
    http.post(mockPath(resetPassword), ({ request }) =>
      run(async () => {
        const { token, password } = await body(resetPassword, request);
        await server.accounts.resetPassword(token, password);
        return noContent();
      }),
    ),

    /* ---------- Account ---------- */
    http.get(mockPath(getMe), ({ request }) =>
      run(() => respond(getMe, server.accounts.me(signedIn(request)))),
    ),
    http.patch(mockPath(updateMe), ({ request }) =>
      run(async () => {
        const user = signedIn(request);
        return respond(updateMe, server.updateMe(user, await body(updateMe, request)));
      }),
    ),
    http.delete(mockPath(deleteMe), ({ request }) =>
      run(async () => {
        const user = customer(request);
        await server.deleteAccount(user, (await body(deleteMe, request)).password);
        return noContent();
      }),
    ),
    http.put(mockPath(setFavouriteGenres), ({ request }) =>
      run(async () => {
        const user = customer(request);
        const { genres } = await body(setFavouriteGenres, request);
        return respond(setFavouriteGenres, server.setFavouriteGenres(user, genres));
      }),
    ),
    http.post(mockPath(changePassword), ({ request }) =>
      run(async () => {
        const user = signedIn(request);
        const { currentPassword, newPassword } = await body(changePassword, request);
        await server.accounts.changePassword(
          user,
          bearer(request) ?? '',
          currentPassword,
          newPassword,
        );
        return noContent();
      }),
    ),
    http.get(mockPath(getMyFilms), ({ request }) =>
      run(() => respond(getMyFilms, server.myFilms(customer(request)))),
    ),

    /* ---------- Claim and payment (docs/04 §8–§9) ---------- */
    http.post(mockPath(claimCheckout), ({ request, params }) =>
      run(() =>
        respond(
          claimCheckout,
          server.claimCheckout(param(params, 'id'), customer(request), localeOf(request)),
        ),
      ),
    ),
    http.post(mockPath(startPayment), ({ request, params }) =>
      run(async () => {
        const user = customer(request);
        const payment = await body(startPayment, request);
        return respond(
          startPayment,
          server.startPayment(param(params, 'id'), user, payment, localeOf(request)),
        );
      }),
    ),
    http.post(mockPath(resendPaymentCode), ({ request, params }) =>
      run(async () => {
        const user = customer(request);
        const { channel } = await body(resendPaymentCode, request);
        return respond(
          resendPaymentCode,
          server.resendPaymentCode(param(params, 'id'), user, channel, localeOf(request)),
        );
      }),
    ),
    http.post(mockPath(confirmPayment), ({ request, params }) =>
      run(async () => {
        const user = customer(request);
        const key = parseValue(idSchema, request.headers.get(IDEMPOTENCY_HEADER));
        const { code } = await body(confirmPayment, request);
        return respond(
          confirmPayment,
          server.confirmPayment(param(params, 'id'), user, code, key, localeOf(request)),
          { status: 201 },
        );
      }),
    ),

    /* ---------- Bookings (docs/04 §10) ---------- */
    http.get(mockPath(getBookings), ({ request }) =>
      run(() =>
        respond(getBookings, {
          bookings: server.bookings(customer(request), localeOf(request)),
        }),
      ),
    ),
    http.get(mockPath(getBookingCalendar), ({ request, params }) =>
      run(() => {
        const text = server.calendar(param(params, 'id'), customer(request));
        return new HttpResponse(getBookingCalendar.response.parse(text), {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': 'attachment; filename="smart-cinema.ics"',
          },
        });
      }),
    ),
    http.get(mockPath(getBooking), ({ request, params }) =>
      run(() =>
        respond(
          getBooking,
          server.booking(param(params, 'id'), customer(request), localeOf(request)),
        ),
      ),
    ),
    http.post(mockPath(cancelBooking), ({ request, params }) =>
      run(() =>
        respond(
          cancelBooking,
          server.cancelBooking(param(params, 'id'), customer(request), localeOf(request)),
        ),
      ),
    ),
    http.post(mockPath(sendFeedback), ({ request, params }) =>
      run(async () => {
        const user = customer(request);
        const feedback = await body(sendFeedback, request);
        return respond(sendFeedback, server.sendFeedback(param(params, 'id'), user, feedback), {
          status: 201,
        });
      }),
    ),

    /* ---------- Ratings and watchlist ---------- */
    http.put(mockPath(rateFilm), ({ request, params }) =>
      run(async () => {
        const user = customer(request);
        const rating = await body(rateFilm, request);
        return respond(rateFilm, server.rateFilm(user, param(params, 'id'), rating));
      }),
    ),
    http.delete(mockPath(removeRating), ({ request, params }) =>
      run(() => {
        server.removeRating(customer(request), param(params, 'id'));
        return noContent();
      }),
    ),
    http.get(mockPath(getWatchlist), ({ request }) =>
      run(() =>
        respond(getWatchlist, { items: server.watchlist(customer(request), localeOf(request)) }),
      ),
    ),
    http.put(mockPath(addToWatchlist), ({ request, params }) =>
      run(() => {
        server.addToWatchlist(customer(request), param(params, 'filmId'));
        return noContent();
      }),
    ),
    http.delete(mockPath(removeFromWatchlist), ({ request, params }) =>
      run(() => {
        server.removeFromWatchlist(customer(request), param(params, 'filmId'));
        return noContent();
      }),
    ),
  ];
}
