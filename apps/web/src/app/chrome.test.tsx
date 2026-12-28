import '../i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANGUAGE_KEY, THEME_KEY } from './preferences';
import { routes } from './router';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 'ok', time: '2026-12-28T19:30:00.000Z' }), {
          status: 200,
        }),
      ),
    ),
  );
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('header and footer', () => {
  it('link to the main pages in the page language', async () => {
    renderAt('/fr');
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Cinémas' }).getAttribute('href')).toBe(
      '/fr/cinemas',
    );
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toBeDefined();
  });

  it('open the same page in another language, right to left in Arabic, and remember it', async () => {
    const router = renderAt('/fr/films?genre=comedy');
    fireEvent.click(await screen.findByRole('button', { name: 'العربية' }));
    expect(router.state.location.pathname).toBe('/ar/films');
    expect(router.state.location.search).toBe('?genre=comedy');
    expect(await screen.findByRole('heading', { name: 'الصفحة غير موجودة' })).toBeDefined();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('ar');
    await act(async () => {
      await router.navigate('/');
    });
    expect(router.state.location.pathname).toBe('/ar');
  });

  it('switch the theme and remember it', async () => {
    renderAt('/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('offer language and theme in the phone menu', async () => {
    renderAt('/de');
    fireEvent.click(await screen.findByRole('button', { name: 'Menü' }));
    const menu = screen.getByRole('dialog', { name: 'Menü' });
    expect(within(menu).getByRole('button', { name: 'Deutsch' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(menu).getByRole('radio', { name: 'Hell' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
