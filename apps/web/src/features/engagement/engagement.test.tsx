import {
  DEMO_CUSTOMER_PASSWORD,
  DEMO_CUSTOMERS,
  DEMO_STAFF,
  DEMO_STAFF_PASSWORD,
} from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { StoredUser } from '../../mocks/server/accounts';
import { renderApp, startMockApi } from '../../test/app';

const { mock, server } = startMockApi();
const [yasmine] = DEMO_CUSTOMERS;
if (!yasmine) throw new Error('The demo data has customers');

afterEach(() => {
  cleanup();
});

function account(email: string): StoredUser {
  const user = mock.accounts.byEmail(email);
  if (!user) throw new Error(`No account for ${email}`);
  return user;
}

function filmId(slug: string): string {
  const film = mock.catalogue.filmBySlug.get(slug);
  if (!film) throw new Error(`No film ${slug}`);
  return film.id;
}

const watchlist = () => mock.myFilms(account(yasmine.email)).watchlist;

async function signedIn(path: string) {
  await mock.signIn(yasmine?.email ?? '', DEMO_CUSTOMER_PASSWORD);
  return renderApp(path);
}

/** The film page's watchlist button (the header has a copy for phones). */
async function watchButton() {
  const [button] = await screen.findAllByRole('button', { name: 'Watchlist' });
  if (!button) throw new Error('No watchlist button');
  return button;
}

describe('watchlist', () => {
  it('adds a film from its page and takes it off again', async () => {
    await signedIn('/en/films/dune-part-two-2024');
    const button = await watchButton();
    await waitFor(() => {
      expect(button.getAttribute('aria-pressed')).toBe('false');
    });
    fireEvent.click(button);
    expect(await screen.findByText('Added to your watchlist.')).toBeDefined();
    await waitFor(() => {
      expect(button.getAttribute('aria-pressed')).toBe('true');
    });
    const header = button.closest('section');
    if (!header) throw new Error('No film header');
    expect(within(header).getByText('On your watchlist')).toBeDefined();
    expect(watchlist()).toContain(filmId('dune-part-two-2024'));

    fireEvent.click(button);
    expect(await screen.findByText('Removed from your watchlist.')).toBeDefined();
    await waitFor(() => {
      expect(button.getAttribute('aria-pressed')).toBe('false');
    });
    expect(watchlist()).not.toContain(filmId('dune-part-two-2024'));
  });

  it('asks a guest to sign in, then adds the film', async () => {
    renderApp('/en/films/dune-part-two-2024');
    fireEvent.click(await watchButton());
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    expect(within(sheet).getByText('Sign in to keep a watchlist.')).toBeDefined();
    fireEvent.change(within(sheet).getByLabelText('Email'), { target: { value: yasmine.email } });
    fireEvent.change(within(sheet).getByLabelText('Password'), {
      target: { value: DEMO_CUSTOMER_PASSWORD },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    expect(await screen.findByText('Added to your watchlist.')).toBeDefined();
    expect(watchlist()).toContain(filmId('dune-part-two-2024'));
  });

  it('lists the films and removes them one by one', async () => {
    await signedIn('/en/watchlist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Watchlist' })).toBeDefined();
    const first = await screen.findByRole('link', { name: 'Interstellar' });
    expect(screen.getByRole('link', { name: 'The Godfather' })).toBeDefined();
    expect(first.closest('article')?.textContent).toMatch(/Next showing: |In cinemas from /);

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Interstellar from your watchlist' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Interstellar' })).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('The Godfather');
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove The Godfather from your watchlist' }),
    );
    expect(await screen.findByText('Your watchlist is empty')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Browse films' }).getAttribute('href')).toBe(
      '/en/films',
    );
    expect(watchlist()).toEqual([]);
  });
});

describe('recommendations', () => {
  it('shows a customer films picked for them, each with its reason', async () => {
    await signedIn('/en');
    const row = await screen.findByRole('region', { name: 'Recommended for you' });
    const reasons = within(row)
      .getAllByText(/^(On your watchlist|Because you|From .+, director of|Highly rated|Popular)/)
      .map((node) => node.textContent);
    expect(reasons.length).toBeGreaterThan(0);
    // Personal reasons come first for a customer with history.
    expect(reasons.some((text) => /^(On your watchlist|Because you|From )/.test(text))).toBe(true);
  });

  it('shows guests popular films instead', async () => {
    renderApp('/en');
    expect(await screen.findByRole('region', { name: 'Popular this week' })).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Recommended for you' })).toBeNull();
  });

  it('suggests similar films on a film page, for every visitor', async () => {
    renderApp('/en/films/inception-2010');
    const row = await screen.findByRole('region', { name: 'You might also like' });
    expect(within(row).getAllByText('Similar to Inception').length).toBeGreaterThan(0);
  });
});

describe('staff on the public site', () => {
  const [member] = DEMO_STAFF;
  if (!member) throw new Error('The demo data has staff');

  it('sees the home page without asking for a customer’s films', async () => {
    const paths: string[] = [];
    server.events.on('request:start', ({ request }) => {
      paths.push(new URL(request.url).pathname);
    });
    await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
    renderApp('/en');
    expect(await screen.findByRole('region', { name: 'Popular this week' })).toBeDefined();
    expect(await screen.findByRole('button', { name: /Sami/ })).toBeDefined();
    expect(paths).toContain('/api/films');
    expect(paths).not.toContain('/api/me/films');
  });

  it('gets no watchlist button on a film page', async () => {
    await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
    renderApp('/en/films/dune-part-two-2024');
    expect(await screen.findByRole('heading', { level: 1, name: 'Dune: Part Two' })).toBeDefined();
    expect(await screen.findByRole('button', { name: /Sami/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Watchlist' })).toBeNull();
  });

  it('gets no watchlist link in the account menu, and an old link leads to the films', async () => {
    await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
    const { router } = renderApp('/en/watchlist');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/films');
    });
    fireEvent.keyDown(await screen.findByRole('button', { name: /Sami/ }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Account' })).toBeDefined();
    expect(screen.queryByRole('menuitem', { name: 'Watchlist' })).toBeNull();
  });

  it('adds nothing when a staff member signs in from the watchlist button', async () => {
    renderApp('/en/films/dune-part-two-2024');
    fireEvent.click(await watchButton());
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    const paths: string[] = [];
    server.events.on('request:start', ({ request }) => {
      paths.push(new URL(request.url).pathname);
    });
    fireEvent.change(within(sheet).getByLabelText('Email'), { target: { value: member.email } });
    fireEvent.change(within(sheet).getByLabelText('Password'), {
      target: { value: DEMO_STAFF_PASSWORD },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    expect(await screen.findByRole('button', { name: /Sami/ })).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Watchlist' })).toBeNull();
    });
    expect(paths.filter((path) => path.startsWith('/api/watchlist'))).toEqual([]);
  });
});

describe('rating from the film page', () => {
  it('shows the customer’s rating of a film they watched', async () => {
    await signedIn('/en/films/inception-2010');
    const button = await screen.findByRole('button', {
      name: 'Change your rating of Inception, now 5 out of 5',
    });
    expect(button.textContent).toBe('Your rating: 5/5');
  });

  it('offers to rate a watched film', async () => {
    await signedIn('/en/films/oppenheimer-2023');
    fireEvent.click(await screen.findByRole('button', { name: 'Rate this film' }));
    expect(await screen.findByRole('dialog', { name: 'Rate Oppenheimer' })).toBeDefined();
  });

  it('offers no rating for a film the customer hasn’t seen', async () => {
    await signedIn('/en/films/dune-part-two-2024');
    await watchButton();
    expect(screen.queryByRole('button', { name: 'Rate this film' })).toBeNull();
  });
});
