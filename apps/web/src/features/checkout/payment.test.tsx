import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
});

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

describe('payment', () => {
  it('a guest signs in at checkout, keeps the timer and pays', async () => {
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

    fireEvent.click(pay);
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

  it('keeps the seats after a declined payment, and books them on the next try', async () => {
    const { pay } = await checkoutSignedIn();
    fireEvent.click(screen.getByLabelText(/Simulate a declined payment/));
    fireEvent.click(pay);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Payment declined')).toBeDefined();
    expect(within(alert).getByText(/your seats are still held/)).toBeDefined();
    expect(mock.currentCheckout('en', account(yasmine.email))).not.toBeNull();

    fireEvent.click(screen.getByLabelText(/Simulate a declined payment/));
    fireEvent.click(pay);
    await confirmed();
  });

  it('shows a new price and pays it after the customer checks it', async () => {
    const { pay, checkout } = await checkoutSignedIn();
    mock.armPaymentTrouble('price-changed');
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
    await confirmed();
    expect(screen.getByText('Paid').nextElementSibling?.textContent).toBe(
      `${String(higher)}\u00a0TND`,
    );
  });

  it('releases the seats when sales have closed, and offers other showtimes', async () => {
    const { pay, checkout, router } = await checkoutSignedIn();
    mock.armPaymentTrouble('sales-closed');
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
    fireEvent.click(pay);
    const dialog = await screen.findByRole('alertdialog', { name: 'Time’s up' });
    expect(within(dialog).getByText(/you weren’t charged/i)).toBeDefined();
  });

  it('asks for a confirmed email before a second booking', async () => {
    await mock.signIn(karim.email, DEMO_CUSTOMER_PASSWORD);
    const user = account(karim.email);
    // The first booking doesn't need it (BR-11).
    const earlier = holdSeats(user, second.id);
    mock.claimCheckout(earlier.id, user, 'en');
    mock.payCheckout(
      earlier.id,
      user,
      { expectedTotalTnd: earlier.totalTnd, simulateDecline: false },
      crypto.randomUUID(),
      'en',
    );
    const { pay } = await checkoutSignedIn(karim.email);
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
    fireEvent.click(pay);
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
    fireEvent.click(pay);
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
