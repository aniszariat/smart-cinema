import '../i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';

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
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE', 'en']);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('routes', () => {
  it('redirects / to the browser language', async () => {
    const router = renderAt('/');
    expect(await screen.findByText(/Projektgerüst/)).toBeDefined();
    expect(router.state.location.pathname).toBe('/de');
  });

  it('adds the language to a path without one', async () => {
    const router = renderAt('/films');
    expect(await screen.findByText('Seite nicht gefunden')).toBeDefined();
    expect(router.state.location.pathname).toBe('/de/films');
  });

  it('sets the page language and direction, and shows the API answer in Tunis time', async () => {
    renderAt('/ar');
    expect(await screen.findByText(/20:30/)).toBeDefined();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('switches back to left to right', async () => {
    renderAt('/en');
    expect(await screen.findByText(/Connected/)).toBeDefined();
    expect(document.documentElement.dir).toBe('ltr');
  });
});
