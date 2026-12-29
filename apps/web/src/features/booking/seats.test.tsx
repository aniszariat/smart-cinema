import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

/** The mock server's clock: tests move it forward to end holds and sales. */
let clock = Date.now();
const { mock, hub } = startMockApi({ now: () => clock });

afterEach(() => {
  cleanup();
  const current = mock.currentCheckout('en');
  if (current) mock.releaseCheckout(current.id, 'en');
});

// Tomorrow's showtimes have open sales whatever the time of the test run.
const tomorrow = mock.catalogue.showtimes.filter((showtime) => showtime.dayOffset === 1);
/** A big room, with couple seats in its back row. */
const big = tomorrow.find((showtime) => showtime.screen.layout.size === 'xl');
const other = tomorrow.find((showtime) => showtime.film !== big?.film);
if (!big || !other) throw new Error('The demo data has showtimes tomorrow');

async function openSeats(showtimeId: string, lang = 'en', name = 'Seat map') {
  const view = renderApp(`/${lang}/showtimes/${showtimeId}/seats`);
  const map = await screen.findByRole('group', { name });
  return { ...view, map };
}

function freeSeats(map: HTMLElement, type = '') {
  return within(map).getAllByRole('button', { name: new RegExp(`${type}.*, free$`) });
}

function first<T>(items: T[]): T {
  const [item] = items;
  if (item === undefined) throw new Error('Expected at least one');
  return item;
}

function freeSeatId(showtimeId: string): string {
  return first(mock.seatMap(showtimeId).seats.filter((seat) => seat.status === 'available')).id;
}

describe('seat map', () => {
  it('shows the room from the screen, with labels for every seat and a legend', async () => {
    const { map } = await openSeats(big.id);
    expect(
      screen.getByRole('heading', { level: 1, name: mock.showtime(big.id, 'en').film.title }),
    ).toBeDefined();
    expect(map.getAttribute('dir')).toBe('ltr');
    expect(freeSeats(map, 'standard').length).toBeGreaterThan(20);
    expect(within(map).getAllByRole('button', { name: /^Row A, seat \d+, standard, \d+\sTND, / }));
    const legend = screen.getByRole('list', { name: 'What the seats show' });
    expect(within(legend).getByText('Couple seat')).toBeDefined();
    expect(screen.getByText('Pick your seats')).toBeDefined();
    expect(screen.getByTestId('hold-timer').textContent).toBe('8:00');
    expect(screen.getByRole('list', { name: 'Booking steps' })).toBeDefined();
  });

  it('holds a seat on click and lets it go on a second click', async () => {
    const { map } = await openSeats(big.id);
    const seat = first(freeSeats(map, 'standard'));
    fireEvent.click(seat);
    // Shown at once, before the answer.
    expect(seat.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.seats).toHaveLength(1);
    });
    expect(seat.getAttribute('aria-label')).toMatch(/, selected$/);
    expect(screen.getByText('1 seat · 1 person')).toBeDefined();
    await waitFor(() => {
      expect(screen.getByTestId('hold-timer').textContent).toMatch(/^[78]:\d\d$/);
    });

    fireEvent.click(seat);
    await waitFor(() => {
      expect(mock.currentCheckout('en')).toBeNull();
    });
    expect(seat.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Pick your seats')).toBeDefined();
  });

  it('counts a couple seat as 2 and stops at 10 people', async () => {
    const { map } = await openSeats(big.id);
    const couples = freeSeats(map, 'couple seat').slice(0, 4);
    const singles = freeSeats(map, 'standard').slice(0, 3);
    expect(couples).toHaveLength(4);
    for (const seat of [...couples, ...singles.slice(0, 2)]) fireEvent.click(seat);
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.peopleCount).toBe(10);
    });
    expect(screen.getByText('6 seats · 10 people')).toBeDefined();

    fireEvent.click(first(singles.slice(2)));
    expect(await screen.findByText(/^You can book up to 10 people at once/)).toBeDefined();
    expect(mock.currentCheckout('en')?.peopleCount).toBe(10);
    // Six holds in a row: slow when the whole suite runs in parallel.
  }, 15_000);

  it('holds the best group of side-by-side seats for the party', async () => {
    const { map } = await openSeats(big.id);
    fireEvent.click(screen.getByRole('button', { name: 'More people' }));
    fireEvent.click(screen.getByRole('button', { name: 'Best available' }));
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.seats).toHaveLength(3);
    });
    const seats = mock.currentCheckout('en')?.seats ?? [];
    expect(new Set(seats.map((seat) => seat.row)).size).toBe(1);
    expect(within(map).getAllByRole('button', { pressed: true })).toHaveLength(3);

    // A smaller party moves the hold onto a new group, keeping the timer.
    const expiresAt = mock.currentCheckout('en')?.expiresAt;
    fireEvent.click(screen.getByRole('button', { name: 'Fewer people' }));
    fireEvent.click(screen.getByRole('button', { name: 'Best available' }));
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.seats).toHaveLength(2);
    });
    expect(mock.currentCheckout('en')?.expiresAt).toBe(expiresAt);
  });

  it('says when someone took the seat a moment earlier', async () => {
    const { map } = await openSeats(big.id);
    const seat = first(freeSeats(map, 'standard'));
    mock.armLostRace();
    fireEvent.click(seat);
    expect(await screen.findByText(/^Someone just took .+\. Pick another seat\.$/)).toBeDefined();
    await waitFor(() => {
      expect(seat.getAttribute('aria-label')).toMatch(/, held by someone else$/);
    });
    expect(seat.getAttribute('aria-disabled')).toBe('true');
    expect(mock.currentCheckout('en')).toBeNull();
  });

  it('asks before releasing seats held for another showtime', async () => {
    mock.createCheckout(
      { showtimeId: other.id, seatIds: [freeSeatId(other.id)], replaceExisting: false },
      'en',
    );
    const { map } = await openSeats(big.id);
    const seat = first(freeSeats(map, 'standard'));

    fireEvent.click(seat);
    let dialog = await screen.findByRole('alertdialog', { name: 'Release your other seats?' });
    expect(
      within(dialog).getByText(new RegExp(mock.showtime(other.id, 'en').film.title)),
    ).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep my seats' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(seat.getAttribute('aria-pressed')).toBe('false');
    expect(mock.currentCheckout('en')?.showtime.id).toBe(other.id);

    fireEvent.click(seat);
    dialog = await screen.findByRole('alertdialog', { name: 'Release your other seats?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Release and continue' }));
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.showtime.id).toBe(big.id);
    });
    expect(seat.getAttribute('aria-pressed')).toBe('true');
  });

  it('tells the visitor when the hold ends and frees the seats', async () => {
    const { map } = await openSeats(big.id);
    const seat = first(freeSeats(map, 'standard'));
    fireEvent.click(seat);
    await waitFor(() => {
      expect(mock.currentCheckout('en')).not.toBeNull();
    });
    clock += 9 * 60_000;
    mock.tick(); // the sweeper: frees the seats and sends checkout:expired
    const dialog = await screen.findByRole('alertdialog', { name: /^Time.s up$/ });
    expect(within(dialog).getByRole('button', { name: 'Choose seats again' })).toBeDefined();
    await waitFor(() => {
      expect(seat.getAttribute('aria-pressed')).toBe('false');
    });
    expect(screen.getByText('Pick your seats')).toBeDefined();
  });

  it('shows other visitors’ changes as they happen', async () => {
    const { map } = await openSeats(big.id);
    const seat = first(freeSeats(map, 'standard'));
    const seatId = seat.dataset.seat ?? '';
    hub.publishSeatsChanged({ showtimeId: big.id, changes: [{ seatId, status: 'booked' }] });
    await waitFor(() => {
      expect(seat.getAttribute('aria-label')).toMatch(/, booked$/);
    });
    expect(seat.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(seat);
    expect(mock.currentCheckout('en')).toBeNull();
  });

  it('moves with the arrow keys and picks with the keyboard', async () => {
    const { map } = await openSeats(big.id);
    const start = within(map)
      .getAllByRole('button')
      .find((seat) => seat.tabIndex === 0);
    if (!start) throw new Error('One seat takes focus');
    start.focus();
    fireEvent.keyDown(start, { key: 'ArrowRight' });
    const next = document.activeElement as HTMLElement;
    expect(next).not.toBe(start);
    expect(next.getAttribute('aria-label')?.split(',')[0]).toBe(
      start.getAttribute('aria-label')?.split(',')[0],
    );
    expect(next.tabIndex).toBe(0);
    expect(start.tabIndex).toBe(-1);
  });

  it('goes on to the checkout once a seat is held', async () => {
    const { map, router } = await openSeats(big.id);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Pick at least one seat to continue.')).toBeDefined();

    fireEvent.click(first(freeSeats(map, 'standard')));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      const id = mock.currentCheckout('en')?.id ?? 'none';
      expect(router.state.location.pathname).toBe(`/en/checkout/${id}`);
    });
  });

  it('releases the hold when the page closes', async () => {
    const sendBeacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: sendBeacon, configurable: true });
    const { map } = await openSeats(big.id);
    fireEvent.click(first(freeSeats(map, 'standard')));
    await waitFor(() => {
      expect(mock.currentCheckout('en')).not.toBeNull();
    });
    window.dispatchEvent(new Event('pagehide'));
    const id = mock.currentCheckout('en')?.id ?? 'none';
    expect(sendBeacon).toHaveBeenCalledWith(`/api/checkouts/${id}/release`);
  });

  it('keeps the map left to right in Arabic', async () => {
    const { map } = await openSeats(big.id, 'ar', 'مخطط القاعة');
    expect(document.documentElement.dir).toBe('rtl');
    expect(map.getAttribute('dir')).toBe('ltr');
    expect(within(map).getAllByRole('button', { name: /^الصف A، المقعد 1،/ }).length).toBe(1);
  });

  it('shows a 404 for an unknown showtime', async () => {
    renderApp('/en/showtimes/6f1d3c1e-8d3b-4c39-9d8e-2d6e2f4a9b10/seats');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined();
  });

  it('stops selling once the film starts', async () => {
    const saved = clock;
    clock = other.startsAtMs + 60_000;
    try {
      renderApp(`/en/showtimes/${other.id}/seats`);
      expect(await screen.findByText('Sales for this showtime have closed')).toBeDefined();
      expect(screen.getByRole('link', { name: 'See other showtimes' })).toBeDefined();
      expect(screen.queryByRole('group', { name: 'Seat map' })).toBeNull();
    } finally {
      clock = saved;
    }
  });
});

describe('hold reminder in the header', () => {
  it('shows the time left on other pages and links back to the seats', async () => {
    mock.createCheckout(
      { showtimeId: big.id, seatIds: [freeSeatId(big.id)], replaceExisting: false },
      'en',
    );
    renderApp('/en/films');
    const chip = await screen.findByRole('link', {
      name: /^Return to your seats, [78]:\d\d left$/,
    });
    expect(chip.getAttribute('href')).toBe(`/en/showtimes/${big.id}/seats`);
  });
});
