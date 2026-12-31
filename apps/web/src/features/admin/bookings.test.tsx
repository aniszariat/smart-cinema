import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

// The mock keeps back-office changes for the whole file.
const { mock } = startMockApi();

afterEach(() => {
  cleanup();
});

function staff(key: string) {
  const member = DEMO_STAFF.find((s) => s.key === key);
  const user = member && mock.accounts.byEmail(member.email);
  if (!member || !user) throw new Error(`No demo staff ${key}`);
  return { member, user };
}

async function openAs(key: string, path: string) {
  await mock.signIn(staff(key).member.email, DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

/** Every booking the user may see, as the API lists them. */
/** The pager's words for the first page of a list of `total`. */
const firstPage = (total: number) =>
  `Bookings 1–${String(Math.min(20, total))} of ${total.toLocaleString('en')}`;

const bookingsOf = (key: string, query: { cinemaId?: string; showtimeId?: string } = {}) =>
  mock.admin.bookings(staff(key).user, { page: 1, pageSize: 1000, ...query }, 'en');

const azurId = () => {
  const azur = mock.catalogue.cinemaBySlug.get('pathe-azur-city');
  if (!azur) throw new Error('No Azur City');
  return azur.id;
};

const detail = () => within(screen.getByRole('complementary', { name: 'Booking details' }));
const findDetail = async () =>
  within(await screen.findByRole('complementary', { name: 'Booking details' }));

describe('bookings', () => {
  it('finds a booking by reference and cancels it with a refund', async () => {
    const booking = bookingsOf('sami').items.find(
      (b) => b.status === 'confirmed' && Date.parse(b.startsAt) > Date.now() + 3_600_000,
    );
    if (!booking) throw new Error('No upcoming booking');
    await openAs('sami', '/en/admin/bookings');
    fireEvent.change(await screen.findByLabelText('Search'), {
      target: { value: booking.reference.toLowerCase() },
    });
    const results = within(await screen.findByRole('region', { name: 'Results' }));
    await waitFor(() => {
      expect(results.getAllByRole('row')).toHaveLength(2);
    });
    expect(results.getByRole('button', { name: booking.reference, pressed: true })).toBeDefined();
    expect(
      await detail().findByRole('heading', { level: 2, name: booking.reference }),
    ).toBeDefined();
    expect(detail().getByText('Not checked in yet')).toBeDefined();
    expect(detail().getByText(/^Visa ending in 4242 · paid /)).toBeDefined();

    fireEvent.click(detail().getByRole('button', { name: 'Cancel with refund' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    const total = `${String(booking.totalTnd)}\u00A0TND`;
    expect(
      dialog.getByRole('heading', { name: `Cancel ${booking.reference} and refund ${total}?` }),
    ).toBeDefined();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel and refund' }));
    expect(
      await screen.findByText(
        // Text matching turns the no-break space into a plain one.
        `${booking.reference} cancelled. ${String(booking.totalTnd)} TND goes back to the Visa ending in 4242.`,
      ),
    ).toBeDefined();
    expect(await detail().findByText(/^Cancelled by Sami Haddad on /)).toBeDefined();
    expect(detail().queryByRole('button', { name: 'Cancel with refund' })).toBeNull();
    expect(detail().getByText(/^Visa ending in 4242 · refunded /)).toBeDefined();
    // The list follows, the customer is emailed and the audit log has it.
    await waitFor(() => {
      expect(results.getAllByText('Cancelled').length).toBeGreaterThan(0);
    });
    expect(mock.accounts.outbox.at(-1)?.subject).toBe('cancellation');
    const [latest] = mock.admin.auditLog(staff('sami').user, { page: 1, pageSize: 1 }).items;
    expect(latest?.action).toBe('booking.cancelled');
    expect(latest?.subject).toBe(booking.reference);
  });

  it('keeps a manager to the bookings of their own cinema', async () => {
    const own = bookingsOf('ines');
    expect(own.total).toBe(bookingsOf('sami', { cinemaId: azurId() }).total);
    await openAs('ines', '/en/admin/bookings');
    expect(await screen.findByText(firstPage(own.total))).toBeDefined();
    cleanup();

    // Another cinema's booking doesn't exist for her.
    const elsewhere = bookingsOf('sami').items.find((b) => b.cinema.id !== azurId());
    await openAs('ines', `/en/admin/bookings?booking=${elsewhere?.id ?? ''}`);
    expect(
      await screen.findByText('This booking doesn’t exist, or it belongs to another cinema.'),
    ).toBeDefined();
    cleanup();

    // A used ticket can't be cancelled.
    const used = own.items.find((b) => b.status === 'checked_in');
    if (!used) throw new Error('No checked-in booking');
    await openAs('ines', `/en/admin/bookings?booking=${used.id}`);
    expect(
      await (await findDetail()).findByText('This ticket was used, so it can’t be cancelled.'),
    ).toBeDefined();
    expect(detail().getByText(/^Checked in /)).toBeDefined();
    expect(detail().queryByRole('button', { name: 'Cancel with refund' })).toBeNull();
  });

  it('lists the bookings of one showtime, from the showtime page', async () => {
    const { items } = bookingsOf('ines');
    const showtimeId = items[0]?.showtimeId ?? '';
    const ofShowtime = bookingsOf('ines', { showtimeId });
    await openAs('ines', `/en/admin/bookings?showtime=${showtimeId}`);
    const results = within(await screen.findByRole('region', { name: 'Results' }));
    await waitFor(() => {
      expect(results.getAllByRole('row')).toHaveLength(Math.min(20, ofShowtime.total) + 1);
    });
    const chip = await screen.findByRole('button', { name: /^Remove filter: / });
    fireEvent.click(chip);
    expect(await screen.findByText(firstPage(items.length))).toBeDefined();
  });
});

describe('screening feedback inbox', () => {
  it('acknowledges a new review and keeps an internal note', async () => {
    const { user } = staff('ines');
    const counts = mock.admin.feedback(user, { page: 1, pageSize: 1 }, 'en').counts;
    expect(counts.new).toBeGreaterThan(0);
    await openAs('ines', '/en/admin/feedback');
    const tabNew = await screen.findByRole('tab', { name: `New ${String(counts.new)}` });
    expect(tabNew.getAttribute('aria-selected')).toBe('true');

    const article = within(await screen.findByRole('article'));
    const [first] = mock.admin.feedback(user, { status: 'new', page: 1, pageSize: 1 }, 'en').items;
    if (!first) throw new Error('No new review');
    expect(article.getByRole('heading', { level: 2, name: first.screen.name })).toBeDefined();
    expect(
      article
        .getByRole('link', { name: `Open booking ${first.booking.reference}` })
        .getAttribute('href'),
    ).toBe(`/en/admin/bookings?q=${first.booking.reference}&booking=${first.booking.id}`);

    fireEvent.click(article.getByRole('button', { name: 'Mark as acknowledged' }));
    expect(await screen.findByText('Marked as acknowledged.')).toBeDefined();
    expect(await screen.findByRole('tab', { name: `New ${String(counts.new - 1)}` })).toBeDefined();
    expect(
      screen.getByRole('tab', { name: `Acknowledged ${String(counts.acknowledged + 1)}` }),
    ).toBeDefined();
    // The review stays open after leaving the "New" list.
    expect(article.queryByRole('button', { name: 'Mark as acknowledged' })).toBeNull();
    expect(article.getByRole('button', { name: 'Mark as resolved' })).toBeDefined();

    fireEvent.change(article.getByLabelText(/^Internal note/), {
      target: { value: 'Technician booked for the speakers.' },
    });
    fireEvent.click(article.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText('Note saved.')).toBeDefined();
    expect(article.getByText(/^Last handled by Ines Gharbi, /)).toBeDefined();
    expect(article.getByRole<HTMLButtonElement>('button', { name: 'Save note' }).disabled).toBe(
      true,
    );
    const saved = mock.admin
      .feedback(user, { page: 1, pageSize: 1000 }, 'en')
      .items.find((f) => f.id === first.id);
    expect(saved?.status).toBe('acknowledged');
    expect(saved?.managerNote).toBe('Technician booked for the speakers.');
  });

  it('filters by reason, and lists every status under "All"', async () => {
    await openAs('ines', '/en/admin/feedback?status=all&reason=sound');
    const list = within(await screen.findByRole('region', { name: 'Feedback list' }));
    const items = await list.findAllByRole('button', { pressed: false });
    for (const item of items) expect(within(item).getByText('Sound')).toBeDefined();
    expect(screen.getByRole('tab', { name: /^All / }).getAttribute('aria-selected')).toBe('true');
  });
});
