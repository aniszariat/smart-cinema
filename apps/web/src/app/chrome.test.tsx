import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../test/app';
import { LANGUAGE_KEY, THEME_KEY } from './preferences';

startMockApi();

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  cleanup();
});

describe('header and footer', () => {
  it('link to the main pages in the page language', async () => {
    renderApp('/fr');
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Cinémas' }).getAttribute('href')).toBe(
      '/fr/cinemas',
    );
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toBeDefined();
  });

  it('open the same page in another language, right to left in Arabic, and remember it', async () => {
    const { router } = renderApp('/fr/films?genre=comedy');
    fireEvent.click(await screen.findByRole('button', { name: 'العربية' }));
    expect(router.state.location.pathname).toBe('/ar/films');
    expect(router.state.location.search).toBe('?genre=comedy');
    expect(await screen.findByRole('heading', { level: 1, name: 'الأفلام' })).toBeDefined();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('ar');
    await act(async () => {
      await router.navigate('/');
    });
    expect(router.state.location.pathname).toBe('/ar');
  });

  it('switch the theme and remember it', async () => {
    renderApp('/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('offer language and theme in the phone menu', async () => {
    renderApp('/de');
    fireEvent.click(await screen.findByRole('button', { name: 'Menü' }));
    const menu = screen.getByRole('dialog', { name: 'Menü' });
    expect(within(menu).getByRole('button', { name: 'Deutsch' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(menu).getByRole('radio', { name: 'Hell' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
