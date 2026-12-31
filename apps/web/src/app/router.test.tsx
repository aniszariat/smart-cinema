import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderApp, startMockApi } from '../test/app';

startMockApi();

beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE', 'en']);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('routes', () => {
  it('redirects / to the browser language', async () => {
    const { router } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Jetzt im Kino' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/de');
  });

  it('adds the language to a path without one', async () => {
    const { router } = renderApp('/films');
    expect(await screen.findByRole('heading', { level: 1, name: 'Filme' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/de/films');
  });

  it('says when a page does not exist', async () => {
    renderApp('/de/nowhere');
    expect(await screen.findByText('Seite nicht gefunden')).toBeDefined();
  });

  it('sets the page language and direction', async () => {
    renderApp('/ar');
    expect(await screen.findByRole('heading', { name: 'يُعرض الآن' })).toBeDefined();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('switches back to left to right', async () => {
    renderApp('/en');
    expect(await screen.findByRole('heading', { name: 'Now showing' })).toBeDefined();
    expect(document.documentElement.dir).toBe('ltr');
  });
});
