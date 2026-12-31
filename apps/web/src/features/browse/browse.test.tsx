import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CINEMA_KEY } from '../../app/preferences';
import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();

afterEach(() => {
  cleanup();
});

describe('home page', () => {
  it('features the newest film and lists now showing, popular and coming soon films', async () => {
    renderApp('/en');
    const newest = mock.films({ status: 'now_showing' }, 'en')[0];
    expect(await screen.findByRole('heading', { level: 1, name: newest?.title })).toBeDefined();
    const nowShowing = screen.getByRole('heading', { name: 'Now showing' }).closest('section');
    if (!nowShowing) throw new Error('The heading is in its section');
    expect(within(nowShowing).getAllByRole('link').length).toBeGreaterThan(12);
    const popular = await screen.findByRole('region', { name: 'Popular this week' });
    expect(within(popular).getAllByText(/^Popular this week/).length).toBeGreaterThan(0);
    const soon = await screen.findByRole('region', { name: 'Coming soon' });
    expect(within(soon).getAllByText(/^From \d+ \w+$/).length).toBeGreaterThan(0);
  });

  it('finds showtimes at a cinema on a day, and remembers the cinema', async () => {
    const { router } = renderApp('/en');
    const cinema = await screen.findByRole('combobox', { name: 'Cinema' });
    await waitFor(() => {
      expect(within(cinema).getAllByRole('option').length).toBe(7);
    });
    fireEvent.change(cinema, { target: { value: 'pathe-sousse' } });
    const date = screen.getByRole('combobox', { name: 'Date' });
    const tomorrow = within(date).getAllByRole('option')[2] as HTMLOptionElement;
    fireEvent.change(date, { target: { value: tomorrow.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Find showtimes' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/films');
    });
    expect(router.state.location.search).toBe(`?cinema=pathe-sousse&date=${tomorrow.value}`);
    expect(localStorage.getItem(CINEMA_KEY)).toBe('pathe-sousse');
    expect(
      await screen.findByRole('button', { name: 'Remove filter: Pathé Sousse' }),
    ).toBeDefined();
  });
});

describe('film list', () => {
  it('searches by director after typing stops, and puts the search in the address', async () => {
    const { router } = renderApp('/en/films');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search' }), {
      target: { value: 'nolan' },
    });
    await waitFor(() => {
      expect(router.state.location.search).toBe('?q=nolan');
    });
    const expected = mock.films({ status: 'now_showing', q: 'nolan' }, 'en');
    expect(expected.length).toBeGreaterThan(1);
    expect(await screen.findByText(`${expected.length} films`)).toBeDefined();
    for (const film of expected) expect(screen.getByText(film.title)).toBeDefined();
  });

  it('filters from the sheet, shows each filter as a chip and offers to clear them', async () => {
    const { router } = renderApp('/en/films');
    fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Animation' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '4DX' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?genre=animation&format=4DX');
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Remove filter: Animation' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Animation' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?format=4DX');
    });

    // Coming-soon films have no showtimes yet, so a format matches none of them.
    fireEvent.click(screen.getByRole('radio', { name: 'Coming soon' }));
    expect(await screen.findByText('No films match your search')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=coming_soon');
    });
    const soon = mock.films({ status: 'coming_soon' }, 'en').length;
    expect(await screen.findByText(`${soon} films`)).toBeDefined();
  });

  it('ignores filters in the address that are not valid', async () => {
    renderApp('/en/films?format=8K&date=tomorrow&genre=Not%20a%20slug');
    const total = mock.films({ status: 'now_showing' }, 'en').length;
    expect(await screen.findByText(`${total} films`)).toBeDefined();
  });
});

describe('film page', () => {
  it('lists the showtimes by cinema, each opening its seat map', async () => {
    renderApp('/en/films/dune-part-two-2024');
    const film = mock.film('dune-part-two-2024', 'en');
    expect(await screen.findByRole('heading', { level: 1, name: film.title })).toBeDefined();
    const { cinemas, date } = mock.filmShowtimes('dune-part-two-2024', {}, 'en');
    const first = cinemas[0];
    if (!first || !date) throw new Error('Dune has showtimes');
    const group = (await screen.findByRole('heading', { name: first.cinema.name })).closest(
      'section',
    );
    if (!group) throw new Error('The cinema heading is in its section');
    const chips = within(group).getAllByRole('link', { name: /, from \d+\sTND/ });
    expect(chips).toHaveLength(first.showtimes.length);
    expect(chips[0]?.getAttribute('href')).toBe(`/en/showtimes/${first.showtimes[0]?.id}/seats`);
    expect(screen.getByRole('button', { name: /Today|Tomorrow/, pressed: true })).toBeDefined();
  });

  it('remembers the chosen cinema for the next film', async () => {
    renderApp('/en/films/dune-part-two-2024');
    const picker = await screen.findByRole('combobox', { name: 'Cinema' });
    await waitFor(() => {
      expect(within(picker).getAllByRole('option').length).toBe(7);
    });
    fireEvent.change(picker, { target: { value: 'le-colisee' } });
    expect(localStorage.getItem(CINEMA_KEY)).toBe('le-colisee');
    cleanup();
    renderApp('/en/films/oppenheimer-2023');
    const next = await screen.findByRole('combobox', { name: 'Cinema' });
    await waitFor(() => {
      expect((next as HTMLSelectElement).value).toBe('le-colisee');
    });
  });

  it('tells when a coming-soon film opens', async () => {
    renderApp('/en/films/pulp-fiction-1994');
    expect(await screen.findByText(/^In cinemas from \d+ \w+$/)).toBeDefined();
  });

  it('shows the cast and details in the second tab', async () => {
    renderApp('/en/films/inception-2010');
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'About the film' }));
    expect(await screen.findByText('Leonardo DiCaprio')).toBeDefined();
    expect(screen.getByText('Christopher Nolan')).toBeDefined();
  });

  it('says "page not found" for an unknown film', async () => {
    renderApp('/en/films/no-such-film');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined();
  });

  it('writes in Arabic with Latin digits', async () => {
    renderApp('/ar/films/dune-part-two-2024');
    expect(await screen.findByRole('tab', { name: 'مواعيد العرض' })).toBeDefined();
    const chip = (await screen.findAllByRole('link', { name: /ابتداءً من/ }))[0];
    expect(chip?.textContent).toMatch(/^\d{2}:\d{2}/);
  });
});

describe('cinemas', () => {
  it('lists the cinemas and filters them as the visitor types', async () => {
    renderApp('/en/cinemas');
    expect(await screen.findByText('1–6 of 6')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'sousse' },
    });
    expect(screen.getByText('1–1 of 1')).toBeDefined();
    expect(screen.getByRole('link', { name: /Pathé Sousse/ })).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'nowhere' },
    });
    expect(screen.getByText('No cinemas match. Try another city.')).toBeDefined();
  });

  it('shows a cinema’s schedule, prices and screens', async () => {
    renderApp('/en/cinemas/pathe-sousse');
    expect(await screen.findByRole('heading', { level: 1, name: 'Pathé Sousse' })).toBeDefined();
    expect(
      (await screen.findAllByRole('link', { name: /, from \d+\sTND/ })).length,
    ).toBeGreaterThan(0);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Prices and screens' }));
    const prices = await screen.findByRole('table');
    expect(within(prices).getByRole('rowheader', { name: '2D' })).toBeDefined();
    expect(screen.getAllByText(/^\d+ seats$/).length).toBe(
      mock.cinema('pathe-sousse', 'en').screens.length,
    );
  });
});
