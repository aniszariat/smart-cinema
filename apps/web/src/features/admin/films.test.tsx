import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

// The mock keeps back-office changes for the whole file: each test works on its own films.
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

function filmTitled(originalTitle: string) {
  const film = mock.catalogue.films.find((f) => f.demo.originalTitle === originalTitle);
  if (!film) throw new Error(`No film ${originalTitle}`);
  return film;
}

const type = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
};
const field = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name);
const tab = (name: RegExp) => screen.getByRole('tab', { name });
// Radix tabs switch on mouse down, as a pointer press does.
const openTab = (name: RegExp) => {
  fireEvent.mouseDown(tab(name));
};
const rowTitles = (table: HTMLElement) =>
  within(table)
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent);

describe('films', () => {
  it('lists the catalogue newest first, with filters in the address and pages', async () => {
    const { router } = await openAs('sami', '/en/admin/films');
    const table = await screen.findByRole('table');
    await within(table).findByRole('link', { name: /^The Godfather/ });
    expect(screen.getByText('Films 1–20 of 24')).toBeDefined();
    const dates = mock.catalogue.films.map((f) => f.releaseDate).sort();
    expect(rowTitles(table)[0]).toMatch(/^The Godfather/);
    expect(filmTitled('The Godfather').releaseDate).toBe(dates.at(-1));
    expect(screen.getByRole('link', { name: 'Import from TMDB' }).getAttribute('href')).toBe(
      '/en/admin/films/import',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Films 21–24 of 24')).toBeDefined();
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);

    // A filter goes back to the first page.
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'coming_soon' } });
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=coming_soon');
    });
    await waitFor(() => {
      expect(screen.getByText(/^Films 1–\d+ of \d+$/).textContent).not.toMatch(/of 24$/);
    });
    const statuses = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[0]?.textContent);
    expect(new Set(statuses)).toEqual(new Set(['Coming soon']));

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: '' } });
    type(screen.getByLabelText('Search'), 'zemeckis');
    await waitFor(() => {
      expect(router.state.location.search).toBe('?q=zemeckis');
    });
    await waitFor(() => {
      expect(rowTitles(table).map((title) => title.split(/\d{4} ·/)[0])).toEqual([
        'Forrest Gump',
        'Back to the Future',
      ]);
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Missing translations only' }));
    expect(await screen.findByText(/No film matches these filters/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }));
    expect(await screen.findByText('Films 1–20 of 24')).toBeDefined();
    expect(router.state.location.search).toBe('');
    expect(field('Search').value).toBe('');
  });

  it('adds a film by hand, checking every field first', async () => {
    const { router } = await openAs('sami', '/en/admin/films/new');
    await screen.findByRole('heading', { level: 1, name: 'Add a film' });
    expect(tab(/^English/).getAttribute('aria-selected')).toBe('true');

    openTab(/^Français/);
    type(field('Title'), 'Le Long Voyage');
    expect(tab(/^Français/).textContent).toContain('Incomplete');
    type(field('Runtime (minutes)'), '0');
    type(field('Trailer link (YouTube)'), 'youtube.com/watch?v=1');
    fireEvent.click(screen.getByRole('button', { name: 'Add a person' }));
    expect(document.activeElement).toBe(field('Name of person 1'));

    // English needs a title: its tab opens on the field.
    fireEvent.click(screen.getByRole('button', { name: 'Save film' }));
    expect(tab(/^English/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(field('Title'));
    expect(screen.getByText('Enter whole minutes from 1 to 600.')).toBeDefined();
    expect(screen.getByText('Choose an age rating.')).toBeDefined();
    expect(
      screen.getByText('Enter a full address starting with https://, or a path starting with /.'),
    ).toBeDefined();
    expect(screen.getAllByText('Fill in this field.')).toHaveLength(3);

    type(field('Title'), 'The Long Journey');
    type(field('Synopsis'), 'Two brothers cross the desert to reach the sea.');
    type(field('Original title'), 'The Long Journey');
    type(field(/^Year/), '2026');
    type(field('Runtime (minutes)'), '118');
    fireEvent.change(screen.getByLabelText('Age rating'), { target: { value: '12' } });
    type(field('Release date in Tunisia'), '2027-03-04');
    type(field('Trailer link (YouTube)'), 'https://www.youtube.com/watch?v=1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Drama' }));
    type(field('Name of person 1'), 'Amira Ben Salem');
    type(field('Character played by person 1'), 'Leila');
    fireEvent.click(screen.getByRole('button', { name: 'Add a person' }));
    fireEvent.change(screen.getByLabelText('Role of person 2'), {
      target: { value: 'director' },
    });
    expect(screen.queryByLabelText('Character played by person 2')).toBeNull();
    type(field('Name of person 2'), 'Karim Haddad');
    expect(screen.getByRole('checkbox', { name: /^Published/ })).toHaveProperty('checked', false);
    fireEvent.click(screen.getByRole('button', { name: 'Save film' }));

    expect(await screen.findByText('The Long Journey added.')).toBeDefined();
    expect(await screen.findByText('Added by hand. Everything stays editable.')).toBeDefined();
    expect(router.state.location.pathname).toMatch(/^\/en\/admin\/films\/[\w-]+$/);
    const film = filmTitled('The Long Journey');
    expect(film.isPublished).toBe(false);
    expect(film.input?.texts.fr).toEqual({ title: 'Le Long Voyage', synopsis: '' });
    // Crew first, then the cast, whatever the order typed.
    expect(film.input?.credits).toEqual([
      { role: 'director', name: 'Karim Haddad', character: null },
      { role: 'cast', name: 'Amira Ben Salem', character: 'Leila' },
    ]);
    expect(film.input?.genres).toEqual(['drama']);
  });

  it('edits a film and takes it off the customers’ site', async () => {
    const interstellar = filmTitled('Interstellar');
    await openAs('sami', `/en/admin/films/${interstellar.id}`);
    await screen.findByRole('heading', { name: 'Title and synopsis' });
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(crumbs.getByText('Interstellar')).toBeDefined();
    const programme = (await screen.findByRole('heading', { name: 'In the programme' })).closest(
      'section',
    );
    expect(programme?.textContent).toMatch(/\d+ upcoming showtimes? in \d+ cinemas?\./);

    const people = screen.getAllByRole('textbox', { name: /^Name of person/ });
    const last = people.at(-1) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: `Remove ${last.value}` }));
    expect(screen.getAllByRole('textbox', { name: /^Name of person/ })).toHaveLength(
      people.length - 1,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /^Published/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save film' }));
    expect(await screen.findByText('Interstellar saved.')).toBeDefined();
    expect(interstellar.isPublished).toBe(false);
    expect(interstellar.input?.credits).toHaveLength(people.length - 1);

    fireEvent.click(crumbs.getByRole('link', { name: 'Films' }));
    fireEvent.change(await screen.findByLabelText('Status'), {
      target: { value: 'unpublished' },
    });
    const table = await screen.findByRole('table');
    await waitFor(() => {
      // With the film the test above added, unpublished: newest release first.
      expect(rowTitles(table)).toEqual([
        expect.stringMatching(/^The Long Journey/),
        expect.stringMatching(/^Interstellar/),
      ]);
    });
    expect(within(table).getAllByText('Not published')).toHaveLength(2);
  });

  it('imports a film from TMDB with the age rating chosen by hand', async () => {
    const { router } = await openAs('sami', '/en/admin/films/import');
    expect(await screen.findByText('Search for a film by its title.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Search TMDB' }));
    expect(screen.getByText('Type a title to search.')).toBeDefined();

    type(field('Film title'), 'batman');
    fireEvent.click(screen.getByRole('button', { name: 'Search TMDB' }));
    expect(await screen.findByText('5 results for “batman”')).toBeDefined();
    expect(router.state.location.search).toBe('?q=batman');
    const results = within(screen.getByRole('region', { name: 'Results' }));
    expect(results.getByRole('button', { name: /^The Batman/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(results.getByRole('button', { name: /^Batman Begins/ }));
    const details = within(screen.getByRole('region', { name: 'Details from TMDB' }));
    expect(details.getByRole('heading', { name: 'Batman Begins' })).toBeDefined();
    expect(details.getByText('Missing: Arabic and German')).toBeDefined();

    fireEvent.click(details.getByRole('button', { name: 'Import film' }));
    expect(
      details.getByText('Choose an age rating: TMDB doesn’t have one for Tunisia.'),
    ).toBeDefined();
    expect(document.activeElement).toBe(details.getByLabelText('Age rating in Tunisia'));
    fireEvent.change(details.getByLabelText('Age rating in Tunisia'), { target: { value: '12' } });
    fireEvent.click(details.getByRole('button', { name: 'Import film' }));

    expect(
      await details.findByText(
        'Batman Begins is in the catalogue, not published yet. Add the text in Arabic and German, then publish it.',
      ),
    ).toBeDefined();
    const film = filmTitled('Batman Begins');
    expect(film.source).toBe('tmdb');
    expect(film.isPublished).toBe(false);
    expect(film.demo.ageRating).toBe('12');
    expect(details.getByRole('link', { name: 'Edit film' }).getAttribute('href')).toBe(
      `/en/admin/films/${film.id}`,
    );
    expect(
      await results.findByRole('button', { name: /^Batman Begins.*In the catalogue$/ }),
    ).toBeDefined();

    // A film already imported links to its page instead.
    type(field('Film title'), 'dark knight');
    fireEvent.click(screen.getByRole('button', { name: 'Search TMDB' }));
    expect(await screen.findByText('This film is already in the catalogue.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Open it' }).getAttribute('href')).toBe(
      `/en/admin/films/${filmTitled('The Dark Knight').id}`,
    );
  });

  it('hides the TMDB import when no TMDB key is set', async () => {
    mock.settings.tmdb = false;
    try {
      await openAs('sami', '/en/admin/films');
      await screen.findByText('Films 1–20 of 26');
      expect(screen.queryByRole('link', { name: 'Import from TMDB' })).toBeNull();
      cleanup();
      await openAs('sami', '/en/admin/films/import');
      expect(
        await screen.findByRole('heading', { name: 'The TMDB import is turned off' }),
      ).toBeDefined();
    } finally {
      mock.settings.tmdb = true;
    }
  });
});
