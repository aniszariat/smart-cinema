import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createControls } from '../../mocks/controls';
import type { StoredUser } from '../../mocks/server/accounts';
import { renderApp, startMockApi } from '../../test/app';

/** The mock server's clock: a test moves it forward to end a hold. */
let clock = Date.now();
const { mock } = startMockApi({ now: () => clock });
const [yasmine, karim] = DEMO_CUSTOMERS;
if (!yasmine || !karim) throw new Error('The demo data has two customers');

beforeEach(() => {
  clock = Date.now();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.scMock = undefined;
});

/** Payment-code messages the mock has sent so far. */
const codesSent = () => mock.outbox().filter((m) => m.subject === 'payment-code').length;

// Tomorrow's showtimes have open sales whatever the time of the test run.
const tomorrow = mock.catalogue.showtimes.filter((s) => s.dayOffset === 1);
const [first, second] = tomorrow;
if (!first || !second) throw new Error('The demo data has showtimes tomorrow');

function account(email: string): StoredUser {
  const user = mock.accounts.byEmail(email);
  if (!user) throw new Error(`No account for ${email}`);
  return user;
}

/** Holds two free standard seats, for a guest or a signed-in customer. */
function holdSeats(viewer: StoredUser | null = null, showtimeId = first?.id ?? '') {
  const free = mock
    .seatMap(showtimeId)
    .seats.filter((seat) => seat.status === 'available' && seat.type === 'standard')
    .slice(0, 2);
  return mock.createCheckout(
    { showtimeId, seatIds: free.map((seat) => seat.id), replaceExisting: false },
    'en',
    viewer,
  );
}

/** Signs in (the refresh "cookie" is set), holds seats and opens the checkout. */
async function checkoutSignedIn(email = yasmine?.email ?? '', password = DEMO_CUSTOMER_PASSWORD) {
  await mock.signIn(email, password);
  const checkout = holdSeats(account(email));
  const view = renderApp(`/en/checkout/${checkout.id}`);
  const pay = await screen.findByRole('button', { name: /^Pay \d+\sTND$/ });
  return { checkout, pay, ...view };
}

async function confirmed() {
  expect(await screen.findByRole('heading', { level: 1, name: 'You’re booked' })).toBeDefined();
}

const TEST_CARD = '4242 4242 4242 4242';

/** Types a card into the form; the expiry and security code are valid ones. */
function typeCard(number = TEST_CARD, expiry = '12/49', securityCode = '123') {
  fireEvent.change(screen.getByLabelText('Card number'), { target: { value: number } });
  fireEvent.change(screen.getByLabelText('Expiry date'), { target: { value: expiry } });
  fireEvent.change(screen.getByLabelText('Security code'), { target: { value: securityCode } });
}

/** The code of the last message the mock sent. */
function sentCode(): string {
  const message = mock.outbox().at(-1);
  if (message?.subject !== 'payment-code' || !message.code) throw new Error('No code was sent');
  return message.code;
}

/** Waits for the code step, then types a code (the one sent, by default) and confirms. */
async function enterCode(code?: string) {
  const input = await screen.findByLabelText('Confirmation code');
  fireEvent.change(input, { target: { value: code ?? sentCode() } });
  fireEvent.click(screen.getByRole('button', { name: /^Confirm and pay/ }));
}

/** Both steps: the test card from the note's button, then the code that was sent. */
async function payWithTestCard(pay: HTMLElement) {
  fireEvent.click(screen.getByRole('button', { name: 'Use the test card' }));
  fireEvent.click(pay);
  await enterCode();
}

/** Books a checkout through the mock directly, as an earlier visit would have. */
function bookDirectly(checkoutId: string, user: StoredUser, totalTnd: number) {
  mock.claimCheckout(checkoutId, user, 'en');
  mock.startPayment(
    checkoutId,
    user,
    {
      card: { number: '4242424242424242', expiry: '12/49', securityCode: '123' },
      expectedTotalTnd: totalTnd,
    },
    'en',
  );
  mock.confirmPayment(checkoutId, user, sentCode(), crypto.randomUUID(), 'en');
}

describe('payment', () => {
  it('a guest signs in at checkout, keeps the timer and pays', async () => {
    // The browser console's controls, which the "Development only" notice reads.
    window.scMock = createControls(mock, ['customer']);
    const checkout = holdSeats();
    const { router } = renderApp(`/en/checkout/${checkout.id}`);
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    fireEvent.change(within(sheet).getByLabelText('Email'), { target: { value: yasmine.email } });
    fireEvent.change(within(sheet).getByLabelText('Password'), {
      target: { value: DEMO_CUSTOMER_PASSWORD },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    expect(await screen.findByText('You’re signed in. Your seats are still held.')).toBeDefined();

    const pay = await screen.findByRole('button', {
      name: `Pay ${String(checkout.totalTnd)}\u00a0TND`,
    });
    // The hold moved to the account with the same end time.
    await waitFor(() => {
      expect(mock.currentCheckout('en', account(yasmine.email))?.id).toBe(checkout.id);
    });
    expect(mock.currentCheckout('en')).toBeNull();
    expect(mock.currentCheckout('en', account(yasmine.email))?.expiresAt).toBe(checkout.expiresAt);
    expect(screen.getByText(`Signed in as ${yasmine.email}`)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Use the test card' }));
    expect(screen.getByLabelText<HTMLInputElement>('Card number').value).toBe(TEST_CARD);
    fireEvent.click(pay);
    expect(
      await screen.findByRole('heading', { name: 'Enter your confirmation code' }),
    ).toBeDefined();
    expect(screen.getByText(/We sent a 6-digit code to .y•+@example\.com./)).toBeDefined();
    expect(screen.getByText(/Visa ending in .4242./)).toBeDefined();
    expect(screen.getByText(`Code sent: \u2066${sentCode()}\u2069`)).toBeDefined();
    await enterCode();
    await confirmed();
    expect(router.state.location.pathname).toMatch(/^\/en\/bookings\/[\w-]+\/confirmed$/);
    const reference = screen.getByText(/^SC-[A-Z0-9]{6}$/).textContent;
    expect(screen.getByRole('img', { name: `QR code for booking ${reference}` })).toBeDefined();
    expect(
      screen.getByText(
        `We emailed your ticket to ${yasmine.email}. Show this QR code at the door.`,
      ),
    ).toBeDefined();
    expect(screen.queryByRole('link', { name: /Back to your seats/ })).toBeNull();
    const steps = screen.getByRole('list', { name: 'Booking steps' });
    expect(within(steps).getByText('Ticket').closest('li')?.getAttribute('aria-current')).toBe(
      'step',
    );
    expect(mock.outbox().some((m) => m.to === yasmine.email && m.subject === 'ticket')).toBe(true);
  });

  it('checks the card before sending it: format, test cards only, expiry', async () => {
    const { pay } = await checkoutSignedIn();
    fireEvent.click(pay);
    expect(await screen.findByText('Enter the card number.')).toBeDefined();
    expect(screen.getByText('Enter the expiry date as MM/YY.')).toBeDefined();
    expect(screen.getByText('Enter the 3-digit security code.')).toBeDefined();
    const number = screen.getByLabelText('Card number');
    expect(document.activeElement).toBe(number);
    const sent = codesSent();

    fireEvent.change(number, { target: { value: '4242424242424241' } });
    expect(screen.getByLabelText<HTMLInputElement>('Card number').value).toBe(
      '4242 4242 4242 4241',
    );
    expect(screen.getByText('Check the card number: a digit is missing or wrong.')).toBeDefined();
    // A real card number, valid but not a test card, is refused before anything is sent.
    fireEvent.change(number, { target: { value: '4012 8888 8888 1881' } });
    expect(screen.getByText(/This payment is simulated, so only test cards work/)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Expiry date'), { target: { value: '0120' } });
    expect(screen.getByLabelText<HTMLInputElement>('Expiry date').value).toBe('01/20');
    expect(screen.getByText('This card has expired. Check the date.')).toBeDefined();
    fireEvent.click(pay);
    expect(codesSent()).toBe(sent);
  });

  it('keeps the seats after a declined card, and books them on the next try', async () => {
    const { pay } = await checkoutSignedIn();
    expect(
      screen.getByText(/The test card .4000 0000 0000 0002. is always declined/),
    ).toBeDefined();
    const sent = codesSent();
    typeCard('4000 0000 0000 0002');
    fireEvent.click(pay);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Payment declined')).toBeDefined();
    expect(within(alert).getByText(/your seats are still held/)).toBeDefined();
    expect(mock.currentCheckout('en', account(yasmine.email))).not.toBeNull();
    expect(codesSent()).toBe(sent);

    typeCard();
    fireEvent.click(pay);
    await enterCode();
    await confirmed();
  });

  it('counts wrong codes, then asks for the card again; the seats stay held', async () => {
    const { pay } = await checkoutSignedIn();
    typeCard();
    fireEvent.click(pay);
    await screen.findByLabelText('Confirmation code');
    const wrong = sentCode() === '000000' ? '111111' : '000000';
    await enterCode(wrong);
    expect(await screen.findByText('That code isn’t right. 2 tries left.')).toBeDefined();
    await enterCode(wrong);
    expect(await screen.findByText('That code isn’t right. 1 try left.')).toBeDefined();
    await enterCode(wrong);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Too many wrong codes')).toBeDefined();
    // The card number is kept; the security code is typed again.
    expect(screen.getByLabelText<HTMLInputElement>('Card number').value).toBe(TEST_CARD);
    expect(screen.getByLabelText<HTMLInputElement>('Security code').value).toBe('');
    expect(mock.currentCheckout('en', account(yasmine.email))).not.toBeNull();
    fireEvent.change(screen.getByLabelText('Security code'), { target: { value: '321' } });
    fireEvent.click(screen.getByRole('button', { name: /^Pay \d+\sTND$/ }));
    await enterCode();
    await confirmed();
  });

  it('sends codes by SMS when the account says so, or by email instead', async () => {
    mock.accounts.update(account(yasmine.email), {
      phone: '+21698123456',
      paymentCodeChannel: 'sms',
    });
    const { pay } = await checkoutSignedIn();
    typeCard();
    fireEvent.click(pay);
    expect(await screen.findByText(/by SMS to .\+216 •• ••• 456./)).toBeDefined();
    expect(mock.outbox().at(-1)).toMatchObject({ to: '+21698123456', channel: 'sms' });
    const wait = screen.getByRole('button', { name: /^New code in 0:[0-3]\d$/ });
    expect(wait.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Send it by email instead' })).toHaveProperty(
      'disabled',
      true,
    );

    // 31 seconds later, on the server and on this device.
    clock += 31_000;
    const later = Date.now() + 31_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    const byEmail = await screen.findByRole('button', { name: 'Send it by email instead' });
    await waitFor(() => {
      expect(byEmail.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(byEmail);
    expect(await screen.findByText(/^We sent a new code to .y•+@example\.com.\.$/)).toBeDefined();
    expect(mock.outbox().at(-1)).toMatchObject({ to: yasmine.email, channel: 'email' });
    expect(screen.queryByRole('button', { name: 'Send it by email instead' })).toBeNull();
    await enterCode();
    await confirmed();
    mock.accounts.update(account(yasmine.email), { phone: null, paymentCodeChannel: 'email' });
  });

  it('says when a code has expired, and goes back to the card on request', async () => {
    const { pay } = await checkoutSignedIn();
    typeCard();
    fireEvent.click(pay);
    await screen.findByLabelText('Confirmation code');
    const code = sentCode();
    clock += 5 * 60_000 + 1000;
    await enterCode(code);
    expect(await screen.findByText('This code has expired. Send a new code.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Change card' }));
    const number = await screen.findByLabelText<HTMLInputElement>('Card number');
    expect(number.value).toBe(TEST_CARD);
    expect(document.activeElement).toBe(number);
  });

  it('extends a short hold to 2 minutes when the code goes out (BR-18)', async () => {
    const { pay } = await checkoutSignedIn();
    clock += 7 * 60_000;
    typeCard();
    fireEvent.click(pay);
    expect(
      await screen.findByText(
        'Your seats are now held for 2 minutes, so you have time to type the code.',
      ),
    ).toBeDefined();
    expect(screen.getByTestId('hold-timer').textContent).toMatch(/^(2:00|1:5\d)$/);
  });

  it('shows a new price and pays it after the customer checks it', async () => {
    const { pay, checkout } = await checkoutSignedIn();
    mock.armPaymentTrouble('price-changed');
    typeCard();
    fireEvent.click(pay);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The price changed')).toBeDefined();
    const higher = checkout.totalTnd + 4;
    expect(alert.textContent).toContain(`${String(higher)}\u00a0TND`);
    expect(alert.textContent).toContain(`${String(checkout.totalTnd)}\u00a0TND`);
    // The old total is struck through in the summary; the button pays the new one.
    const summary = screen.getByRole('region', { name: checkout.showtime.film.title });
    expect(summary.querySelector('s')?.textContent).toBe(`${String(checkout.totalTnd)}\u00a0TND`);
    fireEvent.click(await screen.findByRole('button', { name: `Pay ${String(higher)}\u00a0TND` }));
    await enterCode();
    await confirmed();
    expect(screen.getByText('Paid').nextElementSibling?.textContent).toBe(
      `${String(higher)}\u00a0TND`,
    );
  });

  it('releases the seats when sales have closed, and offers other showtimes', async () => {
    const { pay, checkout, router } = await checkoutSignedIn();
    mock.armPaymentTrouble('sales-closed');
    typeCard();
    fireEvent.click(pay);
    const dialog = await screen.findByRole('alertdialog', { name: 'Sales have closed' });
    await waitFor(() => {
      expect(mock.currentCheckout('en', account(yasmine.email))).toBeNull();
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'See other showtimes' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/en/films/${checkout.showtime.film.slug}`);
    });
  });

  it('says nothing was charged when the hold ended before payment', async () => {
    const { pay } = await checkoutSignedIn();
    clock += 9 * 60_000;
    typeCard();
    fireEvent.click(pay);
    const dialog = await screen.findByRole('alertdialog', { name: 'Time’s up' });
    expect(within(dialog).getByText(/you weren’t charged/i)).toBeDefined();
  });

  it('asks for a confirmed email before a second booking', async () => {
    await mock.signIn(karim.email, DEMO_CUSTOMER_PASSWORD);
    const user = account(karim.email);
    // The first booking doesn't need it (BR-11).
    const earlier = holdSeats(user, second.id);
    bookDirectly(earlier.id, user, earlier.totalTnd);
    const { pay } = await checkoutSignedIn(karim.email);
    typeCard();
    fireEvent.click(pay);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Confirm your email to book again')).toBeDefined();

    fireEvent.click(within(alert).getByRole('button', { name: 'I’ve confirmed it' }));
    expect(await screen.findByText(/isn’t confirmed yet/)).toBeDefined();

    mock.accounts.resendVerification(user);
    const link = mock
      .outbox()
      .filter((m) => m.to === karim.email && m.subject === 'verify')
      .at(-1)?.link;
    const token = new URL(link ?? '', 'http://x').searchParams.get('token') ?? '';
    mock.accounts.verifyEmail(token);
    fireEvent.click(within(alert).getByRole('button', { name: 'I’ve confirmed it' }));
    expect(await screen.findByText('Email confirmed. You can pay now.')).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    fireEvent.click(pay);
    await enterCode();
    await confirmed();
  });
});

describe('confirmation page', () => {
  it('asks a new customer for favourite genres after the first booking', async () => {
    await mock.register({
      firstName: 'Leila',
      lastName: 'Ben Salah',
      email: 'leila@example.com',
      password: 'a-long-password',
      language: 'en',
    });
    const { pay } = await checkoutSignedIn('leila@example.com', 'a-long-password');
    await payWithTestCard(pay);
    await confirmed();
    expect(await screen.findByText('Confirm your email')).toBeDefined();
    const prompt = await screen.findByRole('region', { name: 'What do you like to watch?' });
    fireEvent.click(within(prompt).getByRole('button', { name: 'Save genres' }));
    expect(within(prompt).getByRole('alert').textContent).toMatch(/at least one genre/);
    fireEvent.click(within(prompt).getByRole('button', { name: 'Sci-fi' }));
    fireEvent.click(within(prompt).getByRole('button', { name: 'Thriller' }));
    fireEvent.click(within(prompt).getByRole('button', { name: 'Save genres' }));
    expect(await screen.findByText(/^Saved\. Your recommendations now start from/)).toBeDefined();
    expect(account('leila@example.com').genres).toEqual(['sci-fi', 'thriller']);
  });

  it('downloads the booking for a calendar app', async () => {
    const { pay } = await checkoutSignedIn();
    await payWithTestCard(pay);
    await confirmed();
    const reference = screen.getByText(/^SC-[A-Z0-9]{6}$/).textContent;
    const made: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      made.push(blob);
      return 'blob:calendar';
    });
    URL.revokeObjectURL = vi.fn();
    let downloaded = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloaded = this.download;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    await waitFor(() => {
      expect(downloaded).toBe(`${reference}.ics`);
    });
    expect((await made[0]?.text())?.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });

  it('says so when the booking isn’t found', async () => {
    await mock.signIn(yasmine.email, DEMO_CUSTOMER_PASSWORD);
    renderApp('/en/bookings/6f1d3c1e-8d3b-4c39-9d8e-2d6e2f4a9b10/confirmed');
    expect(await screen.findByText('We couldn’t find this booking.')).toBeDefined();
  });

  it('asks a signed-out visitor to sign in first', async () => {
    renderApp('/en/bookings/6f1d3c1e-8d3b-4c39-9d8e-2d6e2f4a9b10/confirmed');
    expect(await screen.findByText('Sign in to see your tickets.')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeDefined();
  });
});
