import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import { tunisToday, type Booking } from '@smart-cinema/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { StoredUser } from '../../mocks/server/accounts';
import { renderApp, startMockApi } from '../../test/app';

// 15:00 in Tunis (UTC+1 all year): a demo booking starts within 3 hours whenever the tests run.
const afternoon = Date.parse(`${tunisToday()}T15:00:00+01:00`);
const { mock } = startMockApi({ now: () => afternoon });
const [yasmine, karim] = DEMO_CUSTOMERS;
if (!yasmine || !karim) throw new Error('The demo data has two customers');

afterEach(() => {
  cleanup();
});

function account(email: string): StoredUser {
  const user = mock.accounts.byEmail(email);
  if (!user) throw new Error(`No account for ${email}`);
  return user;
}

/** One of Yasmine's bookings, from the demo data. */
function bookingWhere(test: (booking: Booking) => boolean, what: string): Booking {
  const found = mock.bookings(account(yasmine?.email ?? ''), 'en').find(test);
  if (!found) throw new Error(`Yasmine has no booking: ${what}`);
  return found;
}

/** The booking starting within 3 hours: whatever film is on then, so its title changes by day. */
function startsSoon(booking: Booking): boolean {
  return booking.upcoming && !booking.canCancel;
}

/** Her booking of a film, leaving out the one starting soon, which can be of the same film. */
function bookingOf(filmTitle: string): Booking {
  return bookingWhere((b) => b.showtime.film.title === filmTitle && !startsSoon(b), filmTitle);
}

async function signedIn(path: string, email = yasmine?.email ?? '') {
  await mock.signIn(email, DEMO_CUSTOMER_PASSWORD);
  return renderApp(path);
}

describe('my tickets', () => {
  it('lists upcoming bookings, then past and cancelled ones', async () => {
    await signedIn('/en/bookings');
    expect(await screen.findByRole('heading', { level: 1, name: 'My tickets' })).toBeDefined();
    const upcoming = await screen.findByRole('tabpanel');
    // The booking starting soon can be of the same film.
    await within(upcoming).findAllByRole('link', { name: 'Dune: Part Two' });
    expect(within(upcoming).getAllByRole('link', { name: /Show ticket/ })).toHaveLength(2);
    expect(screen.getByRole('tab', { name: /^Upcoming/ }).textContent).toBe('Upcoming2');

    fireEvent.mouseDown(screen.getByRole('tab', { name: /^Past/ }));
    const past = await screen.findByRole('tabpanel', { name: /^Past/ });
    expect(within(past).getByRole('link', { name: 'Oppenheimer' })).toBeDefined();
    expect(within(past).getAllByText('Cancelled')).toHaveLength(2);
    expect(within(past).getByText(/^Cancelled by you · \d+\sTND refunded$/)).toBeDefined();
    expect(within(past).getByText(/^Cancelled by the cinema · /)).toBeDefined();
    // Inception has feedback; Barbie's 7 days are over; Oppenheimer can still have it.
    expect(within(past).getByText('Feedback sent')).toBeDefined();
    expect(within(past).getByText('Feedback closed (7 days after the show)')).toBeDefined();
    expect(within(past).getAllByRole('button', { name: 'How was the screening?' })).toHaveLength(1);
  });

  it('says so when there are no tickets yet', async () => {
    await signedIn('/en/bookings', karim.email);
    expect(await screen.findByText('No tickets yet')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Find a film' }).getAttribute('href')).toBe(
      '/en/films',
    );
  });

  it('asks a signed-out visitor to sign in first', async () => {
    renderApp('/en/bookings');
    expect(await screen.findByText('Sign in to see your tickets.')).toBeDefined();
  });
});

describe('ticket page', () => {
  it('cancels a booking after the customer confirms', async () => {
    const dune = bookingOf('Dune: Part Two');
    await signedIn(`/en/bookings/${dune.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Your ticket' })).toBeDefined();
    expect(screen.getByText(/^Free cancellation until /)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Cancel this booking?' });
    // The safe choice comes first.
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Keep booking', 'Cancel booking']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cancelled booking' }),
    ).toBeDefined();
    expect(screen.getByText(/^Booking cancelled\. We’ll refund \d+\sTND/)).toBeDefined();
    expect(screen.getByText(/^You cancelled this booking on /)).toBeDefined();
    expect(screen.getByText('This ticket is no longer valid')).toBeDefined();
    expect(bookingOf('Dune: Part Two').status).toBe('cancelled');
  });

  it('spells out the 3-hour rule when cancellation has closed', async () => {
    const soon = bookingWhere(startsSoon, 'starting within 3 hours');
    await signedIn(`/en/bookings/${soon.id}`);
    expect(
      await screen.findByText(
        'Cancellation closes 3 hours before the show, so this booking can no longer be cancelled.',
      ),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull();
  });

  it('shows who cancelled a cancelled booking', async () => {
    const topGun = bookingOf('Top Gun: Maverick');
    await signedIn(`/en/bookings/${topGun.id}`);
    expect(await screen.findByText(/^The cinema cancelled this showtime on /)).toBeDefined();
  });

  it('rates a watched film, then changes the rating', async () => {
    const oppenheimer = bookingOf('Oppenheimer');
    await signedIn(`/en/bookings/${oppenheimer.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Rate the film' }));
    const sheet = await screen.findByRole('dialog', { name: 'Rate Oppenheimer' });

    fireEvent.click(within(sheet).getByRole('button', { name: 'Save rating' }));
    expect(within(sheet).getByText('Choose from 1 to 5 stars.')).toBeDefined();

    fireEvent.click(within(sheet).getByRole('radio', { name: '4 out of 5' }));
    fireEvent.change(within(sheet).getByLabelText(/Short review/), {
      target: { value: 'Loud and long, in a good way.' },
    });
    expect(within(sheet).getByText('29/1,000')).toBeDefined();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save rating' }));

    expect(await screen.findByText('Thanks, your rating is saved.')).toBeDefined();
    const changed = await screen.findByRole('button', {
      name: 'Change your rating of Oppenheimer, now 4 out of 5',
    });
    expect(changed.textContent).toBe('Your rating: 4/5');
    expect(mock.myFilms(account(yasmine.email)).ratings).toContainEqual({
      filmId: oppenheimer.showtime.film.id,
      stars: 4,
      review: 'Loud and long, in a good way.',
    });

    fireEvent.click(changed);
    const again = await screen.findByRole('dialog', { name: 'Rate Oppenheimer' });
    expect(within(again).getByRole<HTMLInputElement>('radio', { name: '4 out of 5' }).checked).toBe(
      true,
    );
    fireEvent.click(within(again).getByRole('button', { name: 'Remove rating' }));
    expect(await screen.findByText('Rating removed.')).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Rate the film' })).toBeDefined();
  });

  it('asks for a reason when the screening scored 3 or lower', async () => {
    const oppenheimer = bookingOf('Oppenheimer');
    await signedIn(`/en/bookings/${oppenheimer.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'How was the screening?' }));
    const sheet = await screen.findByRole('dialog', { name: 'How was the screening?' });
    expect(within(sheet).getByText('This is about the cinema, not the film.')).toBeDefined();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Send feedback' }));
    expect(within(sheet).getByText('Choose a score from 1 to 5.')).toBeDefined();

    fireEvent.click(within(sheet).getByRole('radio', { name: '2, Poor' }));
    expect(within(sheet).getByText('What went wrong?')).toBeDefined();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Send feedback' }));
    expect(within(sheet).getByText('Choose at least one reason.')).toBeDefined();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Sound' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Send feedback' }));
    expect(
      await screen.findByText('Thanks for your feedback. We share it with the cinema team.'),
    ).toBeDefined();
    expect(await screen.findByText('Feedback sent')).toBeDefined();
    await waitFor(() => {
      expect(bookingOf('Oppenheimer').feedback).toMatchObject({ score: 2, reasons: ['sound'] });
    });
  });

  it('says when the booking is not the customer’s', async () => {
    await signedIn('/en/bookings/00000000-0000-4000-8000-000000000000');
    expect(await screen.findByText('We couldn’t find this booking.')).toBeDefined();
  });
});
