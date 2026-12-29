import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';
import { CHAT_KEY } from './chat';

/** The mock's daily count lives here, so a test can start with messages already used. */
const usage = new Map<string, string>();
const { mock } = startMockApi({
  storage: {
    getItem: (key) => usage.get(key) ?? null,
    setItem: (key, value) => usage.set(key, value),
  },
});

afterEach(() => {
  cleanup();
  usage.clear();
  sessionStorage.clear();
  mock.settings.assistant = true;
  const current = mock.currentCheckout('en');
  if (current) mock.releaseCheckout(current.id, 'en');
});

function useMessages(count: number) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
  usage.set('sc-mock-assistant-usage', JSON.stringify({ date: today, used: count }));
}

async function openAssistant() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ask the assistant' }));
  return screen.findByRole('dialog', { name: 'Smart Cinema assistant' });
}

describe('assistant', () => {
  it('greets the visitor with three ideas and says how many messages are left', async () => {
    renderApp('/en/films');
    const panel = await openAssistant();
    const log = within(panel).getByRole('log');
    expect(within(log).getByText(/^Hi, I can find films, showtimes and good seats/)).toBeDefined();
    for (const idea of [
      'Something funny tonight',
      'What’s on in IMAX this weekend?',
      'A film for kids on Saturday',
    ]) {
      expect(within(panel).getByRole('button', { name: idea })).toBeDefined();
    }
    expect(await within(panel).findByText(/^10 messages left today · /)).toBeDefined();
    expect(within(panel).getByRole('textbox', { name: 'Message' })).toBeDefined();
  });

  it('answers with showtime cards and offers to find seats next', async () => {
    renderApp('/en/films');
    const panel = await openAssistant();
    fireEvent.click(within(panel).getByRole('button', { name: 'A film for kids on Saturday' }));
    const log = within(panel).getByRole('log');
    expect(within(log).getByText('A film for kids on Saturday')).toBeDefined();
    expect(
      await within(log).findAllByRole('link', { name: 'Choose seats' }, { timeout: 4000 }),
    ).not.toHaveLength(0);
    expect(within(panel).getByRole('button', { name: 'Find 3 seats in the middle' })).toBeDefined();
    expect(within(panel).getByText(/^9 messages left today · /)).toBeDefined();
    // Kept for this tab only.
    expect(JSON.parse(sessionStorage.getItem(CHAT_KEY) ?? '[]')).toHaveLength(2);
  });

  it('sends typed questions and keeps the conversation across pages', async () => {
    const { router } = renderApp('/en/films');
    const panel = await openAssistant();
    const input = within(panel).getByRole('textbox', { name: 'Message' });
    fireEvent.change(input, { target: { value: 'Is Inception on?' } });
    fireEvent.submit(input);
    expect((input as HTMLInputElement).value).toBe('');
    const link = await within(panel).findByRole('link', { name: 'See showtimes' });
    fireEvent.click(link);
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/en\/films\/inception/);
    });
    expect(screen.queryByRole('dialog')).toBeNull();

    const again = await openAssistant();
    expect(within(again).getByText('Is Inception on?')).toBeDefined();
  });

  it('holds suggested seats only when the visitor selects them', async () => {
    const { router } = renderApp('/en/films');
    const panel = await openAssistant();
    fireEvent.click(within(panel).getByRole('button', { name: 'Something funny tonight' }));
    fireEvent.click(
      await within(panel).findByRole('button', { name: 'Find 3 seats in the middle' }),
    );
    const select = await within(panel).findByRole('link', { name: 'Select these seats' });
    expect(mock.currentCheckout('en')).toBeNull();

    fireEvent.click(select);
    await waitFor(() => {
      expect(mock.currentCheckout('en')?.seats).toHaveLength(3);
    });
    expect(router.state.location.pathname).toMatch(/^\/en\/showtimes\/.+\/seats$/);
    // Taken once: going back to this entry doesn't hold them again.
    expect(router.state.location.state).toBeNull();
  });

  it('says when the day’s messages are used up', async () => {
    useMessages(9);
    renderApp('/en/films');
    const panel = await openAssistant();
    expect(await within(panel).findByText(/^1 message left today · /)).toBeDefined();
    fireEvent.click(within(panel).getByRole('button', { name: 'Something funny tonight' }));
    expect(
      await within(panel).findByText('You’ve used today’s 10 messages. Sign in to get 50 a day.'),
    ).toBeDefined();
    expect(within(panel).getByRole('textbox', { name: 'Message' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(within(panel).queryByRole('button', { name: 'Something funny tonight' })).toBeNull();
  });

  it('is hidden while the assistant isn’t configured', async () => {
    mock.settings.assistant = false;
    renderApp('/en/films');
    expect(await screen.findByRole('heading', { level: 1, name: 'Films' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Ask the assistant' })).toBeNull();
  });
});
