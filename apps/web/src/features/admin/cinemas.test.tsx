import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

// The mock keeps back-office changes for the whole file: each test works on its own cinema.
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

function cinemaId(slug: string): string {
  const cinema = mock.catalogue.cinemaBySlug.get(slug);
  if (!cinema) throw new Error(`No cinema ${slug}`);
  return cinema.id;
}

function screenOf(slug: string, name: string) {
  const found = mock.catalogue.cinemaBySlug.get(slug)?.screens.find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name}`);
  return found;
}

async function panel(name: string) {
  const heading = await screen.findByRole('heading', { level: 2, name });
  const section = heading.closest('section');
  if (!section) throw new Error(`No panel ${name}`);
  return within(section);
}

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
};

describe('cinemas', () => {
  it('lists, filters and adds cinemas for a super admin', async () => {
    const { router } = await openAs('sami', '/en/admin/cinemas');
    const table = await screen.findByRole('table');
    await within(table).findByRole('link', { name: /^Pathé Sousse/ });
    expect(within(table).getAllByRole('row')).toHaveLength(7);
    expect(screen.getByText('6 cinemas · 25 screens')).toBeDefined();

    type(screen.getByLabelText('Search'), 'carthage');
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual([expect.stringMatching(/^Ciné Madart/)]);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'inactive' } });
    expect(screen.getByText(/No cinema matches these filters/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }));
    expect(within(table).getAllByRole('row')).toHaveLength(7);

    // Every field is checked before anything is sent; the first wrong one gets focus.
    fireEvent.click(screen.getByRole('button', { name: 'Add a cinema' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add a cinema' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Add cinema' }));
    expect(sheet.getAllByText('Fill in this field.')).toHaveLength(4);
    expect(document.activeElement).toBe(sheet.getByLabelText('Name'));
    type(sheet.getByLabelText('Name'), 'Ciné Lumière');
    fireEvent.change(sheet.getByLabelText('City'), { target: { value: 'sousse' } });
    type(sheet.getByLabelText('Phone'), '+216 73 000 000');
    type(sheet.getByLabelText('Address'), 'Avenue Léopold Senghor, Sousse');
    type(sheet.getByLabelText('Latitude'), '35,83');
    type(sheet.getByLabelText('Longitude'), '200');
    fireEvent.click(sheet.getByRole('button', { name: 'Add cinema' }));
    expect(sheet.getByText('Enter a longitude from -180 to 180, such as 10.1815.')).toBeDefined();
    type(sheet.getByLabelText('Longitude'), '10.63');
    fireEvent.click(sheet.getByRole('button', { name: 'Add cinema' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ciné Lumière' })).toBeDefined();
    expect(router.state.location.pathname).toMatch(/^\/en\/admin\/cinemas\/[\w-]+$/);
    expect(screen.getByText('Sousse · 0 screens · no manager yet')).toBeDefined();
    expect(field('Latitude').value).toBe('35.83');
    // A new cinema waits, turned off, for its screens and prices.
    expect(screen.getByRole('checkbox', { name: /^Active/ })).toHaveProperty('checked', false);
    expect(screen.getByText('No screens yet. Add one, then draw its seat layout.')).toBeDefined();
  });

  it('saves a cinema’s details, screens and prices', async () => {
    await openAs('sami', `/en/admin/cinemas/${cinemaId('pathe-sousse')}`);
    await screen.findByRole('heading', { level: 1, name: 'Pathé Sousse' });
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
        .getByRole('link', { name: 'Cinemas' })
        .getAttribute('href'),
    ).toBe('/en/admin/cinemas');

    type(field('Pre-show minutes'), '90');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter whole minutes from 0 to 60.')).toBeDefined();
    type(field('Pre-show minutes'), '20');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Pathé Sousse saved.')).toBeDefined();

    // A screen's name is unique in its cinema.
    const screens = await panel('Screens');
    fireEvent.click(screens.getByRole('button', { name: 'Add a screen' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add a screen' }));
    type(dialog.getByLabelText('Name'), 'Salle 1');
    fireEvent.click(dialog.getByRole('checkbox', { name: '2D' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Add screen' }));
    expect(dialog.getByText('Pick at least one format.')).toBeDefined();
    fireEvent.click(dialog.getByRole('checkbox', { name: 'IMAX' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Add screen' }));
    expect(
      await dialog.findByText('Another screen of this cinema has this name. Pick another one.'),
    ).toBeDefined();
    type(dialog.getByLabelText('Name'), 'Salle 9');
    fireEvent.click(dialog.getByRole('button', { name: 'Add screen' }));
    expect(await screen.findByText('Salle 9 added. Draw its seat layout next.')).toBeDefined();
    const row = (await screens.findByRole('rowheader', { name: 'Salle 9' })).closest('tr');
    if (!row) throw new Error('No row for Salle 9');
    expect(within(row).getByText('No seats yet')).toBeDefined();
    expect(within(row).getByRole('link', { name: 'Draw the seat layout' })).toBeDefined();
    expect(screen.getByText('Sousse · 7 screens · manager: Nadia Chebbi')).toBeDefined();

    // Every price is a whole number of dinars before the list is sent.
    const prices = await panel('Price list');
    type(await prices.findByLabelText('Standard seat in 2D'), '15');
    type(prices.getByLabelText('Couple seat in 3D'), '');
    type(prices.getByLabelText('Couple seat in 4DX'), '12.5');
    fireEvent.click(prices.getByRole('button', { name: 'Save prices' }));
    expect(prices.getAllByText('Enter whole dinars, 1 or more.')).toHaveLength(2);
    expect(document.activeElement).toBe(prices.getByLabelText('Couple seat in 3D'));
    type(prices.getByLabelText('Couple seat in 3D'), '30');
    type(prices.getByLabelText('Couple seat in 4DX'), '44');
    fireEvent.click(prices.getByRole('button', { name: 'Save prices' }));
    expect(await screen.findByText('Prices saved. New bookings use them.')).toBeDefined();
    expect(
      mock.catalogue.cinemaBySlug
        .get('pathe-sousse')
        ?.prices.find((p) => p.format === '2D' && p.seatType === 'standard')?.priceTnd,
    ).toBe(15);
  });

  it('shows a manager their own cinema, details read only', async () => {
    await openAs('ines', `/en/admin/cinemas/${cinemaId('pathe-azur-city')}`);
    await screen.findByRole('heading', { level: 1, name: 'Pathé Azur City' });
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(
      screen.getByText('A super admin changes these. Customers see the name, address and map.'),
    ).toBeDefined();
    expect(
      (await panel('Screens')).getAllByRole('link', { name: 'Edit seat layout' }),
    ).toHaveLength(8);
    cleanup();

    await openAs('ines', `/en/admin/cinemas/${cinemaId('pathe-sousse')}`);
    expect(
      await screen.findByRole('heading', { name: 'This cinema isn’t in your back office' }),
    ).toBeDefined();
  });

  it('edits a seat layout and saves it as a new version', async () => {
    const salle = screenOf('cine-jamil', 'Salle 2');
    const { router } = await openAs('sami', `/en/admin/screens/${salle.id}/layout`);
    await screen.findByRole('heading', { level: 1, name: 'Seat layout · Salle 2' });
    const capacity = await panel('Capacity');
    const people = salle.layout.capacity;
    expect(capacity.getByText(String(people))).toBeDefined();
    const save = screen.getByRole('button', { name: 'Save as new version' });
    expect(save).toHaveProperty('disabled', true);

    // Erasing the first seat of row A renumbers the row.
    const grid = within(screen.getByRole('group', { name: 'Seat grid' }));
    const first = grid.getAllByRole('button', { name: /^Row A, seat 1, / })[0];
    if (!first) throw new Error('No seat A1');
    const seatsInA = grid.getAllByRole('button', { name: /^Row A, seat / }).length;
    fireEvent.click(screen.getByRole('radio', { name: 'Eraser' }));
    fireEvent.click(first);
    expect(grid.getAllByRole('button', { name: /^Row A, seat / })).toHaveLength(seatsInA - 1);
    expect(
      grid.queryByRole('button', { name: `Row A, seat ${String(seatsInA)}, standard` }),
    ).toBeNull();
    expect(
      capacity.getByText(`Unsaved changes. Version 1 had ${String(people)} people.`),
    ).toBeDefined();

    // Row B renamed A: two seats are called A1, and the layout can't be saved.
    fireEvent.click(screen.getByRole('radio', { name: 'Labels and numbers' }));
    type(screen.getByLabelText('Label of row 2'), 'a');
    expect(
      await screen.findByText('Two seats are called A1. Change a row label or a seat number.'),
    ).toBeDefined();
    fireEvent.click(save);
    expect(
      mock.catalogue.cinemaBySlug.get('cine-jamil')?.screens.find((s) => s.id === salle.id)
        ?.layoutVersion,
    ).toBe(1);
    type(screen.getByLabelText('Label of row 2'), 'BB');
    expect(screen.queryByText(/Two seats are called/)).toBeNull();

    // The customer view draws the draft with the customers' seat map.
    fireEvent.click(screen.getByRole('radio', { name: 'Customer view' }));
    const map = within(await screen.findByRole('group', { name: 'Seat map' }));
    expect(
      map.getAllByRole('button', { name: /^Row BB, seat \d+, standard, free$/ }).length,
    ).toBeGreaterThan(0);

    // Leaving asks first.
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Ciné Jamil',
      }),
    );
    const leave = within(await screen.findByRole('alertdialog', { name: 'Leave without saving?' }));
    fireEvent.click(leave.getByRole('button', { name: 'Keep editing' }));
    expect(router.state.location.pathname).toBe(`/en/admin/screens/${salle.id}/layout`);

    fireEvent.click(save);
    expect(
      await screen.findByText(
        /^Saved as version 2\. Showtimes you create on Salle 2 from now on use it\./,
      ),
    ).toBeDefined();
    expect((await panel('Versions')).getByText('Version 2 · current')).toBeDefined();
    expect(capacity.getByText(String(people - 1))).toBeDefined();
    const saved = mock.catalogue.cinemaBySlug
      .get('cine-jamil')
      ?.screens.find((s) => s.id === salle.id);
    expect(saved?.layoutVersion).toBe(2);
    expect(saved?.seats.some((seat) => seat.row === 'BB')).toBe(true);
  });
});
