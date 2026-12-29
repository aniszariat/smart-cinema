import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();

afterEach(() => {
  cleanup();
  const current = mock.currentCheckout('en');
  if (current) mock.releaseCheckout(current.id, 'en');
});

const showtime = mock.catalogue.showtimes.find(
  (s) => s.dayOffset === 1 && s.screen.layout.size === 'xl',
);
if (!showtime) throw new Error('The demo data has showtimes tomorrow');

/** Holds two standard seats and a couple seat, as a guest would on the seat map. */
function holdSeats() {
  const free = mock.seatMap(showtime?.id ?? '').seats.filter((seat) => seat.status === 'available');
  const standard = free.filter((seat) => seat.type === 'standard').slice(0, 2);
  const couple = free.find((seat) => seat.type === 'couple');
  if (!couple) throw new Error('The big room has couple seats');
  return mock.createCheckout(
    {
      showtimeId: showtime?.id ?? '',
      seatIds: [...standard, couple].map((seat) => seat.id),
      replaceExisting: false,
    },
    'en',
  );
}

async function signInSheet() {
  return screen.findByRole('dialog', { name: 'Sign in to continue' });
}

describe('checkout', () => {
  it('sums up the booking with the server’s prices and keeps counting down', async () => {
    const checkout = holdSeats();
    renderApp(`/en/checkout/${checkout.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeDefined();
    fireEvent.keyDown(await signInSheet(), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    const summary = screen.getByRole('region', { name: checkout.showtime.film.title });
    expect(within(summary).getByText(checkout.showtime.cinema.name)).toBeDefined();
    expect(within(summary).getByText(/ · standard$/)).toBeDefined();
    expect(within(summary).getByText(/ · couple seat$/)).toBeDefined();
    expect(
      within(summary).getByText(new RegExp(`^${String(checkout.totalTnd)}\\sTND$`)),
    ).toBeDefined();
    expect(screen.getByTestId('hold-timer').textContent).toMatch(/^[78]:\d\d$/);
    const steps = screen.getByRole('list', { name: 'Booking steps' });
    expect(within(steps).getByText('Payment').closest('li')?.getAttribute('aria-current')).toBe(
      'step',
    );
    expect(screen.getByRole('link', { name: 'Change seats' }).getAttribute('href')).toBe(
      `/en/showtimes/${checkout.showtime.id}/seats`,
    );
  });

  it('asks a guest to sign in at once, keeping the seats and their timer', async () => {
    const checkout = holdSeats();
    renderApp(`/en/checkout/${checkout.id}`);
    const sheet = await signInSheet();
    expect(within(sheet).getByText(/^Your seats are held\. [78]:\d\d left\.$/)).toBeDefined();
    expect(within(sheet).getByRole('tab', { name: 'Sign in', selected: true })).toBeDefined();

    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // Nothing on this page opened it: focus goes to the start of the page content.
    await waitFor(() => {
      expect(document.activeElement?.id).toBe('main');
    });
    expect(mock.currentCheckout('en')?.id).toBe(checkout.id);

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    const again = await signInSheet();
    expect(
      within(again).getByRole('tab', { name: 'Create account', selected: true }),
    ).toBeDefined();
  });

  it('says so when nothing is held', async () => {
    renderApp('/en/checkout/6f1d3c1e-8d3b-4c39-9d8e-2d6e2f4a9b10');
    expect(await screen.findByText('You have no seats held right now.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Find a film' }).getAttribute('href')).toBe(
      '/en/films',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sends an old link to the checkout that holds the seats', async () => {
    const checkout = holdSeats();
    const { router } = renderApp('/en/checkout/6f1d3c1e-8d3b-4c39-9d8e-2d6e2f4a9b10');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/en/checkout/${checkout.id}`);
    });
  });
});

describe('sign-in sheet', () => {
  it('opens from the header on any page, without a hold', async () => {
    renderApp('/en/films');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await signInSheet();
    expect(within(sheet).queryByText(/Your seats are held/)).toBeNull();
    expect(within(sheet).getByLabelText('Email').getAttribute('autocomplete')).toBe('email');
    expect(within(sheet).getByLabelText('Password').getAttribute('autocomplete')).toBe(
      'current-password',
    );
  });

  it('checks each field when the visitor leaves it, and every field on submit', async () => {
    renderApp('/en/films');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await signInSheet();
    const email = within(sheet).getByLabelText('Email');

    // Passing through an empty field says nothing yet.
    fireEvent.blur(email);
    expect(within(sheet).queryByText('Fill in this field.')).toBeNull();

    fireEvent.change(email, { target: { value: 'leila@example' } });
    expect(within(sheet).queryByText(/^Enter an email address/)).toBeNull();
    fireEvent.blur(email);
    expect(within(sheet).getByText('Enter an email address like name@example.com.')).toBeDefined();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    // The error goes as soon as the address is right.
    fireEvent.change(email, { target: { value: 'leila@example.com' } });
    expect(within(sheet).queryByText(/^Enter an email address/)).toBeNull();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    expect(within(sheet).getByText('Fill in this field.')).toBeDefined();
    expect(document.activeElement).toBe(within(sheet).getByLabelText('Password'));
  });

  it('asks new customers for their name, a long enough password and the terms', async () => {
    renderApp('/en/films');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await signInSheet();
    fireEvent.mouseDown(within(sheet).getByRole('tab', { name: 'Create account' }));
    const submit = await within(sheet).findByRole('button', {
      name: 'Create account and continue',
    });
    fireEvent.change(within(sheet).getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.click(submit);
    expect(within(sheet).getAllByText('Fill in this field.')).toHaveLength(3);
    expect(within(sheet).getByText('Use 8 to 128 characters.')).toBeDefined();
    expect(within(sheet).getByText('Accept the terms to create an account.')).toBeDefined();
    expect(document.activeElement).toBe(within(sheet).getByLabelText('First name'));

    fireEvent.change(within(sheet).getByLabelText('First name'), { target: { value: 'Leila' } });
    fireEvent.change(within(sheet).getByLabelText('Last name'), {
      target: { value: 'Ben Salah' },
    });
    fireEvent.change(within(sheet).getByLabelText('Email'), {
      target: { value: 'leila@example.com' },
    });
    fireEvent.change(within(sheet).getByLabelText('Password'), {
      target: { value: 'popcorn-night' },
    });
    fireEvent.click(within(sheet).getByLabelText('I accept the terms of use'));
    expect(within(sheet).queryByText('Fill in this field.')).toBeNull();
    fireEvent.click(submit);
    // A valid form opens the account and closes the sheet.
    expect(
      await screen.findByRole('button', { name: 'Account menu, Leila Ben Salah' }),
    ).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Sign in to continue' })).toBeNull();
  });
});
