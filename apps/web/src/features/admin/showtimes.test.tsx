import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { addDays, tunisToday } from '@smart-cinema/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { filmTitle } from '../../mocks/server/catalogue';
import { renderApp, startMockApi } from '../../test/app';
import { clock, minutesInto } from './showtimes/plan';

// The mock keeps back-office changes for the whole file: each test plans on its own screens.
const { mock } = startMockApi();

afterEach(() => {
  cleanup();
});

async function openAs(key: string, path: string) {
  const member = DEMO_STAFF.find((s) => s.key === key);
  if (!member) throw new Error(`No demo staff ${key}`);
  await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

const today = () => tunisToday(new Date());

function cinema(slug: string) {
  const found = mock.catalogue.cinemaBySlug.get(slug);
  if (!found) throw new Error(`No cinema ${slug}`);
  return found;
}

function screenOf(slug: string, name: string) {
  const found = cinema(slug).screens.find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name} in ${slug}`);
  return found;
}

function filmTitled(originalTitle: string) {
  const film = mock.catalogue.films.find((f) => f.demo.originalTitle === originalTitle);
  if (!film) throw new Error(`No film ${originalTitle}`);
  return film;
}

const change = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const figure = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

async function openNewShowtime() {
  fireEvent.click(await screen.findByRole('button', { name: 'New showtime' }));
  return screen.findByRole('complementary', { name: 'New showtime' });
}

describe('showtime planner', () => {
  it('shows a manager the day of their own cinema only', async () => {
    const azur = cinema('pathe-azur-city');
    const tomorrow = addDays(today(), 1);
    await openAs('ines', `/en/admin/showtimes?date=${tomorrow}`);
    const timeline = await screen.findByRole('region', { name: 'Day timeline' });
    const shows = mock.catalogue.showtimes.filter(
      (s) => s.cinema.id === azur.id && s.date === tomorrow,
    );
    expect(shows.length).toBeGreaterThan(0);
    expect(within(timeline).getAllByRole('link')).toHaveLength(shows.length);
    expect(screen.queryByRole('heading', { name: 'Pathé Sousse' })).toBeNull();

    const panel = within(await openNewShowtime());
    const screens = panel.getByLabelText<HTMLSelectElement>('Screen');
    expect(screens.querySelector('optgroup')).toBeNull();
    expect([...screens.options].slice(1).map((o) => o.text)).toEqual(
      azur.screens.map((s) => s.name),
    );
    cleanup();

    // Another cinema's showtime doesn't exist for her.
    const elsewhere = mock.catalogue.showtimes.find((s) => s.cinema.id !== azur.id);
    await openAs('ines', `/en/admin/showtimes/${elsewhere?.id ?? ''}`);
    expect(await screen.findByRole('heading', { name: 'Showtime not found' })).toBeDefined();
  });

  it('names the showtime a new one clashes with, then creates it on a free evening', async () => {
    const salle = screenOf('pathe-azur-city', 'Salle 3');
    const tomorrow = addDays(today(), 1);
    const taken = mock.catalogue.showtimes.find(
      (s) => s.screen.id === salle.id && s.date === tomorrow && s.status === 'scheduled',
    );
    if (!taken) throw new Error('No showtime in Salle 3 tomorrow');
    const film = filmTitled('Oppenheimer');
    const { router } = await openAs('sami', `/en/admin/showtimes?date=${tomorrow}`);
    await openNewShowtime();
    change('Film', film.id);
    change('Screen', salle.id);
    await waitFor(() => {
      expect(field('Format').value).toBe('2D');
    });
    change('Start', clock(taken.localStart));
    const range = `${clock(taken.localStart)}–${clock(minutesInto(tomorrow, taken.endsAt))}`;
    expect(
      await screen.findByText(`Clashes with ${filmTitle(taken.film, 'en')}, ${range}`),
    ).toBeDefined();
    expect(screen.getByText('Pick another start time or screen.')).toBeDefined();
    // The page refuses it before asking the server.
    fireEvent.click(screen.getByRole('button', { name: 'Create showtime' }));
    expect(document.activeElement).toBe(field('Start'));

    // A day without shows: the planner follows the form's date.
    const day = addDays(today(), 30);
    change('Date', day);
    await waitFor(() => {
      expect(router.state.location.search).toBe(`?date=${day}`);
    });
    change('Start', '20:00');
    expect(await screen.findByText('Salle 3 is free, cleaning included.')).toBeDefined();
    expect(screen.getByText('Ends 23:15 · film 180 min + pre-show 15 min')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Create showtime' }));
    expect(
      await screen.findByText(/^Oppenheimer added to Salle 3 on .+ at 20:00\.$/),
    ).toBeDefined();
    expect(
      await screen.findByRole('link', { name: /^Oppenheimer, Salle 3, 20:00 to 23:15, 0 of/ }),
    ).toBeDefined();
    // The form stays open for the next show, from when the screen is free again.
    expect(field('Start').value).toBe('23:30');
    expect(
      mock.catalogue.showtimes.filter((s) => s.screen.id === salle.id && s.date === day),
    ).toHaveLength(1);
  });

  it('repeats a showtime, and lists the days the server finds taken', async () => {
    const salle = screenOf('pathe-azur-city', 'Salle 5');
    const film = filmTitled('Oppenheimer');
    const first = addDays(today(), 31);
    await openAs('sami', `/en/admin/showtimes?date=${first}`);
    await openNewShowtime();
    change('Film', film.id);
    change('Screen', salle.id);
    change('Start', '20:00');
    change('Until', addDays(first, 4));
    expect(await screen.findByText(/^Creates 5 showtimes from /)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Create 5 showtimes' }));
    expect(await screen.findByText('5 showtimes of Oppenheimer added to Salle 5.')).toBeDefined();

    // The form moved on to when the screen is free again; back to 20:00 on the day before, which
    // is free, and the three days after it, which the repeat above took.
    expect(field('Start').value).toBe('23:30');
    change('Date', addDays(first, -1));
    change('Start', '20:00');
    await screen.findByText('Salle 5 is free, cleaning included.');
    change('Until', addDays(first, 2));
    fireEvent.click(screen.getByRole('button', { name: 'Create 4 showtimes' }));
    expect(await screen.findByText('Salle 5 isn’t free on every day:')).toBeDefined();
    expect(screen.getAllByText(/^.+: Oppenheimer, 20:00–23:15$/)).toHaveLength(3);
    expect(
      mock.catalogue.showtimes.filter(
        (s) => s.screen.id === salle.id && s.date === addDays(first, -1),
      ),
    ).toHaveLength(0);
  });
});

describe('showtime page', () => {
  it('blocks and frees a seat, then cancels the showtime with refunds', async () => {
    const azur = cinema('pathe-azur-city');
    const day = addDays(today(), 2);
    const showtime = mock.catalogue.showtimes.find(
      (s) => s.cinema.id === azur.id && s.date === day && s.seeded && s.status === 'scheduled',
    );
    if (!showtime) throw new Error('No seeded showtime');
    const title = filmTitle(showtime.film, 'en');
    await openAs('sami', `/en/admin/showtimes/${showtime.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeDefined();
    expect(screen.getByText('On sale')).toBeDefined();
    expect(screen.getByRole('link', { name: 'See its bookings' }).getAttribute('href')).toBe(
      `/en/admin/bookings?showtime=${showtime.id}`,
    );
    const blocked = Number(figure('Blocked')?.split(' ')[0]);

    const toggle = screen.getByRole('button', { name: 'Block seats' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    // Booked seats can't be blocked.
    const booked = screen.getAllByRole('button', { name: /, booked$/ })[0];
    if (booked) fireEvent.click(booked);
    const free = screen.getAllByRole('button', { name: /, free$/ })[0];
    if (!free) throw new Error('No free seat');
    const seatName = free.getAttribute('aria-label')?.replace(/, free$/, '') ?? '';
    fireEvent.click(free);
    await waitFor(() => {
      expect(figure('Blocked')).toMatch(new RegExp(`^${String(blocked + 1)} seats?$`));
    });
    fireEvent.click(screen.getByRole('button', { name: `${seatName}, blocked by the cinema` }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: `${seatName}, free` })).toBeDefined();
    });
    expect(figure('Blocked')).toMatch(new RegExp(`^${String(blocked)} seats?$`));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel showtime' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/^Cancel .+ on .+ at \d\d:\d\d\?$/)).toBeDefined();
    fireEvent.click(dialog.getByRole('button', { name: /^Cancel and refund \d+ bookings?$/ }));
    expect(
      await screen.findByText(/^Showtime cancelled\. \d+ bookings? refunded\.$/),
    ).toBeDefined();
    expect(screen.getByText('Cancelled', { selector: 'span' })).toBeDefined();
    expect(screen.getByText(/^Cancelled on .+ by Sami Haddad\./)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Cancel showtime' })).toBeNull();
    // Every seat is free again, holds included.
    expect(figure('Booked')).toMatch(/^0 of /);
    expect(figure('Held right now')).toBe('0 people');
    expect(showtime.status).toBe('cancelled');
  });
});
