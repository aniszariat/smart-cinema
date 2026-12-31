import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import {
  apiErrorSchema,
  bookingSchema,
  checkoutSchema,
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  getBookings,
  getMyFilms,
  getRecommendations,
  getShowtimeSeats,
  getSimilarFilms,
  getWatchlist,
  IDEMPOTENCY_HEADER,
  meSchema,
  paymentChallengeAnswerSchema,
  sessionSchema,
  type ErrorCode,
} from '@smart-cinema/shared';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MockServer } from '../server/MockServer';
import { handlersFor } from './index';

const ORIGIN = window.location.origin;
const HOUR = 3_600_000;
const http = setupServer();
let clock = 0;
let mock: MockServer;
const [yasmine, karim] = DEMO_CUSTOMERS;

beforeAll(() => {
  http.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  // A Wednesday at 10:00 in Tunis, so every demo booking finds a showtime.
  clock = Date.parse('2027-01-06T09:00:00Z');
  mock = new MockServer({ visitors: false, now: () => clock });
  http.resetHandlers(...handlersFor(['guest', 'customer'], mock, { assistantDelayMs: [0, 0] }));
});
afterAll(() => {
  http.close();
});

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${ORIGIN}/api${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  const isJson = response.headers.get('Content-Type')?.includes('json') ?? false;
  return {
    status: response.status,
    json: isJson ? (JSON.parse(text) as unknown) : undefined,
    text,
  };
}

function errorCode(json: unknown): ErrorCode {
  return apiErrorSchema.parse(json).error.code;
}

async function signIn(email: string, password = DEMO_CUSTOMER_PASSWORD): Promise<string> {
  const { status, json } = await call('POST', '/auth/login', { body: { email, password } });
  expect(status).toBe(200);
  return sessionSchema.parse(json).accessToken;
}

/** Holds two standard seats of a showtime at least 6 hours away (the nth one), as the guest. */
async function holdSeats(token?: string, nth = 0) {
  const showtime = mock.catalogue.showtimes.filter((s) => s.startsAtMs > clock + 6 * HOUR)[nth];
  if (!showtime) throw new Error('No showtime');
  const map = getShowtimeSeats.response.parse(
    (await call('GET', `/showtimes/${showtime.id}/seats`)).json,
  );
  const seatIds = map.seats
    .filter((s) => s.status === 'available' && s.type === 'standard')
    .slice(0, 2)
    .map((s) => s.id);
  const { status, json } = await call('POST', '/checkouts', {
    token,
    body: { showtimeId: showtime.id, seatIds },
  });
  expect(status).toBe(201);
  return checkoutSchema.parse(json);
}

const TEST_CARD = { number: '4242424242424242', expiry: '12/49', securityCode: '123' };

/** Payment step 1 (docs/04 §9): the card; a code goes out. */
function startPay(checkoutId: string, token: string, expectedTotalTnd: number, card = TEST_CARD) {
  return call('POST', `/checkouts/${checkoutId}/payment`, {
    token,
    body: { card, expectedTotalTnd },
  });
}

/** The code of the last message the mock sent. */
function lastCode(): string {
  const message = mock.outbox().at(-1);
  expect(message?.subject).toBe('payment-code');
  return message?.code ?? '';
}

/** Payment step 2: the code, with its own idempotency key. */
function confirm(checkoutId: string, token: string, code: string, key = crypto.randomUUID()) {
  return call('POST', `/checkouts/${checkoutId}/payment/confirm`, {
    token,
    body: { code },
    headers: { [IDEMPOTENCY_HEADER]: key },
  });
}

/** Both steps with the test card and the code that was sent; a refused step 1 answers as is. */
async function pay(checkoutId: string, token: string, expectedTotalTnd: number) {
  const started = await startPay(checkoutId, token, expectedTotalTnd);
  if (started.status !== 200) return started;
  return confirm(checkoutId, token, lastCode());
}

describe('sessions', () => {
  it('registers, refuses a taken email, and signs in with the right password only', async () => {
    const body = {
      firstName: 'Leila',
      lastName: 'Ben Salah',
      email: 'leila@example.com',
      password: 'popcorn-night',
      language: 'ar',
    };
    const created = await call('POST', '/auth/register', { body });
    expect(created.status).toBe(201);
    const session = sessionSchema.parse(created.json);
    expect(session.user).toMatchObject({
      firstName: 'Leila',
      emailVerified: false,
      language: 'ar',
    });
    expect(mock.outbox().at(-1)).toMatchObject({ to: 'leila@example.com', subject: 'welcome' });

    expect(errorCode((await call('POST', '/auth/register', { body })).json)).toBe('EMAIL_TAKEN');
    const wrong = await call('POST', '/auth/login', {
      body: { email: body.email, password: 'not-it' },
    });
    expect(wrong.status).toBe(401);
    expect(errorCode(wrong.json)).toBe('INVALID_CREDENTIALS');
    const unknown = await call('POST', '/auth/login', {
      body: { email: 'nobody@example.com', password: 'not-it' },
    });
    expect(errorCode(unknown.json)).toBe('INVALID_CREDENTIALS');
    expect(await signIn(body.email, body.password)).toMatch(/^mock-access-/);
  });

  it('refreshes with the CSRF header only, and signing out ends the refresh', async () => {
    await signIn(yasmine?.email ?? '');
    expect((await call('POST', '/auth/refresh')).status).toBe(403);
    const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };
    const refreshed = await call('POST', '/auth/refresh', { headers: csrf });
    expect(refreshed.status).toBe(200);
    const { accessToken } = sessionSchema.parse(refreshed.json);
    expect((await call('GET', '/me', { token: accessToken })).status).toBe(200);

    expect((await call('POST', '/auth/logout', { token: accessToken, headers: csrf })).status).toBe(
      204,
    );
    expect((await call('GET', '/me', { token: accessToken })).status).toBe(401);
    expect(errorCode((await call('POST', '/auth/refresh', { headers: csrf })).json)).toBe(
      'UNAUTHENTICATED',
    );
  });

  it('ends access tokens after their lifetime', async () => {
    const token = await signIn(yasmine?.email ?? '');
    clock += 16 * 60_000;
    expect(errorCode((await call('GET', '/me', { token })).json)).toBe('UNAUTHENTICATED');
    // Guest endpoints answer 401 too, so the web app refreshes instead of acting as a guest.
    expect((await call('GET', '/checkouts/current', { token })).status).toBe(401);
  });

  it('verifies the email and resets the password with single-use links', async () => {
    const token = await signIn(karim?.email ?? '');
    expect((await call('POST', '/auth/resend-verification', { token })).status).toBe(204);
    const verifyLink = mock.outbox().at(-1)?.link ?? '';
    const verifyToken = new URL(verifyLink, ORIGIN).searchParams.get('token');
    expect(
      (await call('POST', '/auth/verify-email', { body: { token: verifyToken } })).status,
    ).toBe(204);
    const again = await call('POST', '/auth/verify-email', { body: { token: verifyToken } });
    expect(errorCode(again.json)).toBe('LINK_INVALID');

    // The same answer whether or not the email has an account.
    expect(
      (await call('POST', '/auth/forgot-password', { body: { email: 'nobody@example.com' } }))
        .status,
    ).toBe(204);
    const sent = mock.outbox().length;
    await call('POST', '/auth/forgot-password', { body: { email: karim?.email } });
    expect(mock.outbox().length).toBe(sent + 1);
    const resetToken = new URL(mock.outbox().at(-1)?.link ?? '', ORIGIN).searchParams.get('token');
    const reset = await call('POST', '/auth/reset-password', {
      body: { token: resetToken, password: 'a-new-password' },
    });
    expect(reset.status).toBe(204);
    expect((await call('GET', '/me', { token })).status).toBe(401);
    expect(await signIn(karim?.email ?? '', 'a-new-password')).toBeTruthy();
  });
});

describe('claim and payment (docs/04 §8–§9)', () => {
  it('claims the guest checkout without moving the timer, pays once per key, books the seats', async () => {
    const checkout = await holdSeats();
    const token = await signIn(karim?.email ?? '');
    const claimed = checkoutSchema.parse(
      (await call('POST', `/checkouts/${checkout.id}/claim`, { token })).json,
    );
    expect(claimed.expiresAt).toBe(checkout.expiresAt);

    expect((await startPay(checkout.id, token, checkout.totalTnd)).status).toBe(200);
    const code = lastCode();
    const key = crypto.randomUUID();
    const request = () => confirm(checkout.id, token, code, key);
    const first = await request();
    expect(first.status).toBe(201);
    const booking = bookingSchema.parse(first.json);
    expect(booking).toMatchObject({ status: 'confirmed', upcoming: true, canCancel: true });
    expect(booking.totalTnd).toBe(checkout.totalTnd);
    expect(bookingSchema.parse((await request()).json).id).toBe(booking.id);

    const map = getShowtimeSeats.response.parse(
      (await call('GET', `/showtimes/${checkout.showtime.id}/seats`)).json,
    );
    const statuses = map.seats.filter((s) => booking.seats.some((b) => b.id === s.id));
    expect(statuses.every((s) => s.status === 'booked')).toBe(true);
    expect(mock.outbox().at(-1)?.subject).toBe('ticket');
  });

  it('needs the idempotency key and a signed-in owner', async () => {
    const checkout = await holdSeats();
    const token = await signIn(karim?.email ?? '');
    const noKey = await call('POST', `/checkouts/${checkout.id}/payment/confirm`, {
      token,
      body: { code: '123456' },
    });
    expect(errorCode(noKey.json)).toBe('VALIDATION_FAILED');
    // Not claimed yet: the checkout is still the guest's.
    expect(errorCode((await pay(checkout.id, token, checkout.totalTnd)).json)).toBe('NOT_FOUND');
    expect((await pay(checkout.id, '', checkout.totalTnd)).status).toBe(401);
  });

  it('answers each payment problem in the documented order', async () => {
    const checkout = await holdSeats();
    const token = await signIn(yasmine?.email ?? '');
    await call('POST', `/checkouts/${checkout.id}/claim`, { token });

    const declined = await startPay(checkout.id, token, checkout.totalTnd, {
      ...TEST_CARD,
      number: '4000000000000002',
    });
    expect(declined.status).toBe(402);
    expect(errorCode(declined.json)).toBe('PAYMENT_DECLINED');

    mock.armPaymentTrouble('price-changed');
    const changed = await pay(checkout.id, token, checkout.totalTnd);
    const error = apiErrorSchema.parse(changed.json).error;
    expect(error.code).toBe('PRICE_CHANGED');
    expect(error.details).toEqual({ totalTnd: checkout.totalTnd + 4 });
    expect((await pay(checkout.id, token, checkout.totalTnd + 4)).status).toBe(201);
  });

  it('closes sales, and ends with HOLD_EXPIRED once the hold is over', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const first = await holdSeats(token);
    mock.armPaymentTrouble('sales-closed');
    expect(errorCode((await pay(first.id, token, first.totalTnd)).json)).toBe('SALES_CLOSED');

    expect((await call('DELETE', `/checkouts/${first.id}`, { token })).status).toBe(200);
    const second = await holdSeats(token, 1);
    clock += 9 * 60_000;
    expect(errorCode((await pay(second.id, token, second.totalTnd)).json)).toBe('HOLD_EXPIRED');
  });

  it('lets an unverified customer book once, then asks to confirm the email (BR-11)', async () => {
    const token = await signIn(karim?.email ?? '');
    const first = await holdSeats(token);
    expect((await pay(first.id, token, first.totalTnd)).status).toBe(201);
    const second = await holdSeats(token);
    const refused = await pay(second.id, token, second.totalTnd);
    expect(refused.status).toBe(403);
    expect(errorCode(refused.json)).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('card and confirmation code (P-03, P-07, BR-18)', () => {
  async function claimedHold() {
    const token = await signIn(yasmine?.email ?? '');
    const checkout = await holdSeats(token);
    return { token, checkout };
  }

  it('accepts only the test cards, after the card format', async () => {
    const { token, checkout } = await claimedHold();
    const otherCard = await startPay(checkout.id, token, checkout.totalTnd, {
      ...TEST_CARD,
      number: '4012888888881881',
    });
    expect(otherCard.status).toBe(400);
    expect(errorCode(otherCard.json)).toBe('TEST_CARD_REQUIRED');
    const badDigit = await startPay(checkout.id, token, checkout.totalTnd, {
      ...TEST_CARD,
      number: '4242424242424241',
    });
    expect(errorCode(badDigit.json)).toBe('VALIDATION_FAILED');
    const mastercard = await startPay(checkout.id, token, checkout.totalTnd, {
      ...TEST_CARD,
      number: '5555555555554444',
    });
    const { challenge } = paymentChallengeAnswerSchema.parse(mastercard.json);
    expect(challenge.card).toEqual({ brand: 'mastercard', last4: '4444' });
    expect(challenge.totalTnd).toBe(checkout.totalTnd);
  });

  it('sends the code by email, or by SMS once the account has a mobile (A-07)', async () => {
    const { token, checkout } = await claimedHold();
    const byEmail = paymentChallengeAnswerSchema.parse(
      (await startPay(checkout.id, token, checkout.totalTnd)).json,
    );
    expect(byEmail.challenge).toMatchObject({
      channel: 'email',
      sentTo: 'y•••••••••••••••@example.com',
      codesLeft: 2,
    });
    expect(mock.outbox().at(-1)).toMatchObject({ to: yasmine?.email, channel: 'email' });
    const emailCode = lastCode();

    const me = await call('PATCH', '/me', {
      token,
      body: { phone: '+21698123456', paymentCodeChannel: 'sms' },
    });
    expect(meSchema.parse(me.json)).toMatchObject({
      phone: '+21698123456',
      paymentCodeChannel: 'sms',
    });
    const bySms = paymentChallengeAnswerSchema.parse(
      (await startPay(checkout.id, token, checkout.totalTnd)).json,
    );
    expect(bySms.challenge).toMatchObject({ channel: 'sms', sentTo: '+216 •• ••• 456' });
    expect(mock.outbox().at(-1)).toMatchObject({ to: '+21698123456', channel: 'sms' });
    // A new card entry replaces the earlier code.
    const smsCode = lastCode();
    if (emailCode !== smsCode) {
      expect(errorCode((await confirm(checkout.id, token, emailCode)).json)).toBe(
        'PAYMENT_CODE_WRONG',
      );
    }
    expect((await confirm(checkout.id, token, smsCode)).status).toBe(201);
  });

  it('counts wrong codes and locks the attempt after 3', async () => {
    const { token, checkout } = await claimedHold();
    await startPay(checkout.id, token, checkout.totalTnd);
    const right = lastCode();
    const wrong = right === '000000' ? '111111' : '000000';
    const first = await confirm(checkout.id, token, wrong);
    expect(first.status).toBe(400);
    expect(apiErrorSchema.parse(first.json).error.details).toEqual({ attemptsLeft: 2 });
    const second = await confirm(checkout.id, token, wrong);
    expect(apiErrorSchema.parse(second.json).error.details).toEqual({ attemptsLeft: 1 });
    const third = await confirm(checkout.id, token, wrong);
    expect(third.status).toBe(409);
    expect(errorCode(third.json)).toBe('PAYMENT_CODE_LOCKED');
    expect(errorCode((await confirm(checkout.id, token, right)).json)).toBe('PAYMENT_CODE_LOCKED');
    expect(
      errorCode(
        (await call('POST', `/checkouts/${checkout.id}/payment/code`, { token, body: {} })).json,
      ),
    ).toBe('PAYMENT_CODE_LOCKED');
    // Entering the card again starts over; the seats were held all along.
    expect((await pay(checkout.id, token, checkout.totalTnd)).status).toBe(201);
  });

  it('sends a new code 30 seconds apart, 3 per card entry; a code works 5 minutes', async () => {
    const { token, checkout } = await claimedHold();
    await startPay(checkout.id, token, checkout.totalTnd);
    const resend = (body = {}) =>
      call('POST', `/checkouts/${checkout.id}/payment/code`, { token, body });
    const soon = await resend();
    expect(soon.status).toBe(429);
    expect(apiErrorSchema.parse(soon.json).error.details).toEqual({ retryAfterSeconds: 30 });
    clock += 30_000;
    const second = paymentChallengeAnswerSchema.parse((await resend({ channel: 'email' })).json);
    expect(second.challenge.codesLeft).toBe(1);
    clock += 30_000;
    const third = paymentChallengeAnswerSchema.parse((await resend()).json);
    expect(third.challenge.codesLeft).toBe(0);
    clock += 30_000;
    expect(errorCode((await resend()).json)).toBe('PAYMENT_CODE_LIMIT');

    const code = lastCode();
    clock += 5 * 60_000 - 30_000;
    expect(errorCode((await confirm(checkout.id, token, code)).json)).toBe('PAYMENT_CODE_EXPIRED');
  });

  it('extends a short hold to 2 minutes, once per checkout (BR-18)', async () => {
    const { token, checkout } = await claimedHold();
    clock += 7 * 60_000;
    const first = paymentChallengeAnswerSchema.parse(
      (await startPay(checkout.id, token, checkout.totalTnd)).json,
    );
    expect(first.holdExtended).toBe(true);
    expect(Date.parse(first.checkout.expiresAt)).toBe(clock + 120_000);
    clock += 90_000;
    // Past the first 8 minutes, the seats are still held.
    const map = getShowtimeSeats.response.parse(
      (await call('GET', `/showtimes/${checkout.showtime.id}/seats`, { token })).json,
    );
    const mine = map.seats.filter((s) => checkout.seats.some((c) => c.id === s.id));
    expect(mine.every((s) => s.status === 'mine')).toBe(true);
    const again = paymentChallengeAnswerSchema.parse(
      (await startPay(checkout.id, token, checkout.totalTnd)).json,
    );
    expect(again.holdExtended).toBe(false);
    const code = lastCode();
    clock += 31_000;
    expect(errorCode((await confirm(checkout.id, token, code)).json)).toBe('HOLD_EXPIRED');
  });
});

describe('payment codes in the profile (A-07)', () => {
  it('keeps a mobile number, and sends codes by SMS only with one', async () => {
    const token = await signIn(karim?.email ?? '');
    const start = meSchema.parse((await call('GET', '/me', { token })).json);
    expect(start).toMatchObject({ phone: null, paymentCodeChannel: 'email' });
    const noPhone = await call('PATCH', '/me', { token, body: { paymentCodeChannel: 'sms' } });
    expect(errorCode(noPhone.json)).toBe('VALIDATION_FAILED');
    const saved = await call('PATCH', '/me', {
      token,
      body: { phone: '+21622333444', paymentCodeChannel: 'sms' },
    });
    expect(meSchema.parse(saved.json).paymentCodeChannel).toBe('sms');
    expect(errorCode((await call('PATCH', '/me', { token, body: { phone: null } })).json)).toBe(
      'VALIDATION_FAILED',
    );
    const back = await call('PATCH', '/me', {
      token,
      body: { phone: null, paymentCodeChannel: 'email' },
    });
    expect(meSchema.parse(back.json)).toMatchObject({ phone: null, paymentCodeChannel: 'email' });
  });
});

describe('bookings (docs/04 §10)', () => {
  it('lists upcoming bookings first, then the past and cancelled ones', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const { bookings } = getBookings.response.parse(
      (await call('GET', '/bookings', { token })).json,
    );
    const upcoming = bookings.filter((b) => b.upcoming);
    expect(upcoming.length).toBe(2);
    expect(bookings.slice(0, 2).every((b) => b.upcoming)).toBe(true);
    expect(bookings.some((b) => b.cancelReason === 'showtime_cancelled')).toBe(true);
    const soon = upcoming.find((b) => !b.canCancel);
    expect(soon).toBeDefined();
    expect(bookings.find((b) => b.feedback)?.feedback?.score).toBe(5);
  });

  it('cancels until 3 hours before the start and frees the seats', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const { bookings } = getBookings.response.parse(
      (await call('GET', '/bookings', { token })).json,
    );
    const open = bookings.find((b) => b.canCancel);
    const closed = bookings.find((b) => b.upcoming && !b.canCancel);
    if (!open || !closed) throw new Error('Demo bookings missing');

    expect(errorCode((await call('POST', `/bookings/${closed.id}/cancel`, { token })).json)).toBe(
      'CANCELLATION_CLOSED',
    );
    const cancelled = bookingSchema.parse(
      (await call('POST', `/bookings/${open.id}/cancel`, { token })).json,
    );
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancelReason: 'customer',
      upcoming: false,
    });
    expect(cancelled.refundTnd).toBe(open.totalTnd);
    const map = getShowtimeSeats.response.parse(
      (await call('GET', `/showtimes/${open.showtime.id}/seats`)).json,
    );
    const freed = map.seats.filter((s) => open.seats.some((b) => b.id === s.id));
    expect(freed.every((s) => s.status === 'available')).toBe(true);
  });

  it('shows only the customer’s own bookings, and makes a calendar file', async () => {
    const yasmineToken = await signIn(yasmine?.email ?? '');
    const karimToken = await signIn(karim?.email ?? '');
    const { bookings } = getBookings.response.parse(
      (await call('GET', '/bookings', { token: yasmineToken })).json,
    );
    const id = bookings[0]?.id ?? '';
    expect((await call('GET', `/bookings/${id}`, { token: karimToken })).status).toBe(404);
    const ics = await call('GET', `/bookings/${id}/calendar.ics`, { token: yasmineToken });
    expect(ics.text).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics.text).toContain(bookings[0]?.reference);
  });

  it('takes feedback once, after the show and with a reason for low scores', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const { bookings } = getBookings.response.parse(
      (await call('GET', '/bookings', { token })).json,
    );
    const open = bookings.find((b) => b.feedbackOpen);
    const upcoming = bookings.find((b) => b.upcoming);
    if (!open || !upcoming) throw new Error('Demo bookings missing');
    const path = `/bookings/${open.id}/feedback`;

    const noReason = await call('POST', path, { token, body: { score: 2, reasons: [] } });
    expect(errorCode(noReason.json)).toBe('VALIDATION_FAILED');
    expect(
      (await call('POST', path, { token, body: { score: 2, reasons: ['sound'], comment: 'Loud' } }))
        .status,
    ).toBe(201);
    const twice = await call('POST', path, { token, body: { score: 5, reasons: [] } });
    expect(errorCode(twice.json)).toBe('FEEDBACK_CLOSED');
    const early = await call('POST', `/bookings/${upcoming.id}/feedback`, {
      token,
      body: { score: 5, reasons: [] },
    });
    expect(errorCode(early.json)).toBe('FORBIDDEN');
  });
});

describe('account, ratings and watchlist', () => {
  it('rates watched films only, and keeps the watchlist', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const films = getMyFilms.response.parse((await call('GET', '/me/films', { token })).json);
    const watched = films.watched[0] ?? '';
    const unseen = mock.catalogue.films.find((f) => !films.watched.includes(f.id))?.id ?? '';

    const rated = await call('PUT', `/films/${watched}/rating`, {
      token,
      body: { stars: 4, review: '  ' },
    });
    expect(rated.json).toEqual({ filmId: watched, stars: 4, review: null });
    const refused = await call('PUT', `/films/${unseen}/rating`, { token, body: { stars: 4 } });
    expect(errorCode(refused.json)).toBe('FORBIDDEN');

    expect((await call('PUT', `/watchlist/${unseen}`, { token })).status).toBe(204);
    const { items } = getWatchlist.response.parse(
      (await call('GET', '/watchlist', { token })).json,
    );
    expect(items[0]?.film.id).toBe(unseen);
    expect((await call('DELETE', `/watchlist/${unseen}`, { token })).status).toBe(204);
  });

  it('updates the profile and favourite genres', async () => {
    const token = await signIn(karim?.email ?? '');
    const me = await call('PATCH', '/me', { token, body: { theme: 'light', language: 'de' } });
    expect(me.json).toMatchObject({ theme: 'light', language: 'de' });
    const genres = await call('PUT', '/me/genres', { token, body: { genres: ['comedy'] } });
    expect(genres.json).toMatchObject({ favouriteGenres: ['comedy'] });
  });

  it('changes the password with the current one, keeping this session', async () => {
    const token = await signIn(karim?.email ?? '');
    const other = await signIn(karim?.email ?? '');
    const wrong = await call('POST', '/me/password', {
      token,
      body: { currentPassword: 'nope', newPassword: 'another-one' },
    });
    expect(errorCode(wrong.json)).toBe('INVALID_CREDENTIALS');
    const changed = await call('POST', '/me/password', {
      token,
      body: { currentPassword: DEMO_CUSTOMER_PASSWORD, newPassword: 'another-one' },
    });
    expect(changed.status).toBe(204);
    expect((await call('GET', '/me', { token })).status).toBe(200);
    expect((await call('GET', '/me', { token: other })).status).toBe(401);
  });

  it('refuses to delete an account with upcoming bookings, then anonymizes it', async () => {
    const yasmineToken = await signIn(yasmine?.email ?? '');
    const refused = await call('DELETE', '/me', {
      token: yasmineToken,
      body: { password: DEMO_CUSTOMER_PASSWORD },
    });
    expect(errorCode(refused.json)).toBe('ACCOUNT_HAS_UPCOMING_BOOKINGS');

    const token = await signIn(karim?.email ?? '');
    const deleted = await call('DELETE', '/me', {
      token,
      body: { password: DEMO_CUSTOMER_PASSWORD },
    });
    expect(deleted.status).toBe(204);
    const again = await call('POST', '/auth/login', {
      body: { email: karim?.email, password: DEMO_CUSTOMER_PASSWORD },
    });
    expect(errorCode(again.json)).toBe('INVALID_CREDENTIALS');
  });
});

describe('recommendations and the assistant', () => {
  it('gives personal picks with reasons to customers with history, popular films otherwise', async () => {
    const guest = getRecommendations.response.parse((await call('GET', '/recommendations')).json);
    expect(guest.personal).toBe(false);
    const token = await signIn(yasmine?.email ?? '');
    const mine = getRecommendations.response.parse(
      (await call('GET', '/recommendations', { token })).json,
    );
    expect(mine.personal).toBe(true);
    expect(mine.items.length).toBeGreaterThan(0);
    // Already booked or watched films are not suggested.
    expect(mine.items.map((i) => i.film.slug)).not.toContain('dune-part-two-2024');
    expect(mine.items.map((i) => i.film.slug)).not.toContain('inception-2010');
    const karimToken = await signIn(karim?.email ?? '');
    const cold = getRecommendations.response.parse(
      (await call('GET', '/recommendations', { token: karimToken })).json,
    );
    expect(cold.personal).toBe(false);
  });

  it('suggests similar films to everyone', async () => {
    const { items } = getSimilarFilms.response.parse(
      (await call('GET', '/films/inception-2010/similar')).json,
    );
    expect(items.length).toBeGreaterThan(0);
    expect(items[0]?.reason).toEqual({ kind: 'similar', film: 'Inception' });
    expect(items.map((i) => i.film.slug)).not.toContain('inception-2010');
  });

  it('shows a customer their bookings and gives them 50 messages a day', async () => {
    const token = await signIn(yasmine?.email ?? '');
    const status = await call('GET', '/assistant/status', { token });
    expect(status.json).toMatchObject({ dailyLimit: 50, remaining: 50 });
    const reply = await call('POST', '/assistant/chat', {
      token,
      body: { locale: 'en', messages: [{ role: 'user', content: 'My next booking' }] },
    });
    const cards = (reply.json as { cards: { type: string }[] }).cards;
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.type === 'booking')).toBe(true);

    const guest = await call('POST', '/assistant/chat', {
      body: { locale: 'en', messages: [{ role: 'user', content: 'My next booking' }] },
    });
    expect((guest.json as { cards: unknown[] }).cards).toEqual([]);
  });
});
