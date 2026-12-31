import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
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

/** Today's count for the guest, or for a customer by account id. */
function useMessages(count: number, userId?: string) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
  const key = userId ? `sc-mock-assistant-usage:${userId}` : 'sc-mock-assistant-usage';
  usage.set(key, JSON.stringify({ date: today, used: count }));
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

describe('assistant for a signed-in customer', () => {
  const [yasmine] = DEMO_CUSTOMERS;

  async function openSignedIn() {
    await mock.signIn(yasmine?.email ?? '', DEMO_CUSTOMER_PASSWORD);
    renderApp('/en/films');
    await screen.findByRole('button', { name: /^Account menu/ });
    return openAssistant();
  }

  it('greets the customer by name with their own ideas', async () => {
    const panel = await openSignedIn();
    expect(within(panel).getByText(/^Hi Yasmine! I can find films/)).toBeDefined();
    for (const idea of ['My next booking', 'Recommend me a film', 'Something funny tonight']) {
      expect(within(panel).getByRole('button', { name: idea })).toBeDefined();
    }
    expect(await within(panel).findByText(/^50 messages left today · /)).toBeDefined();
  });

  it('shows the next bookings with a link to each ticket', async () => {
    const panel = await openSignedIn();
    fireEvent.click(within(panel).getByRole('button', { name: 'My next booking' }));
    const log = within(panel).getByRole('log');
    expect(
      await within(log).findByText(/^Your next booking: /, {}, { timeout: 4000 }),
    ).toBeDefined();
    const tickets = within(log).getAllByRole('link', { name: 'Show ticket' });
    expect(tickets.length).toBeGreaterThan(0);
    expect(tickets[0]?.getAttribute('href')).toMatch(/^\/en\/bookings\/[\w-]+$/);
    expect(within(panel).getByRole('button', { name: 'Recommend me a film' })).toBeDefined();
  });

  it('recommends films with the reason for each', async () => {
    const panel = await openSignedIn();
    fireEvent.click(within(panel).getByRole('button', { name: 'Recommend me a film' }));
    const log = within(panel).getByRole('log');
    expect(
      await within(log).findByText(
        'Here are films picked for you, with the reason for each:',
        {},
        {
          timeout: 4000,
        },
      ),
    ).toBeDefined();
    expect(within(log).getAllByRole('link', { name: 'See showtimes' }).length).toBeGreaterThan(0);
    expect(
      within(log).getAllByText(/^(On your watchlist|Because you|From |Popular|Highly rated)/)
        .length,
    ).toBeGreaterThan(0);
  });

  it('starts a new conversation on sign-in and on sign-out', async () => {
    renderApp('/en/films');
    let panel = await openAssistant();
    fireEvent.click(within(panel).getByRole('button', { name: 'Something funny tonight' }));
    await within(panel).findAllByRole('link', { name: 'Choose seats' }, { timeout: 4000 });
    fireEvent.keyDown(panel, { key: 'Escape' });

    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Sign in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    fireEvent.change(await within(sheet).findByLabelText('Email'), {
      target: { value: yasmine?.email },
    });
    fireEvent.change(within(sheet).getByLabelText('Password'), {
      target: { value: DEMO_CUSTOMER_PASSWORD },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    const menu = await screen.findByRole('button', { name: /^Account menu/ });

    panel = await openAssistant();
    expect(within(panel).getByText(/^Hi Yasmine!/)).toBeDefined();
    expect(within(panel).queryByText('Something funny tonight', { selector: 'p, div' })).toBeNull();
    expect(within(panel).queryByRole('link', { name: 'Choose seats' })).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'My next booking' }));
    await within(panel).findAllByRole('link', { name: 'Show ticket' }, { timeout: 4000 });
    fireEvent.keyDown(panel, { key: 'Escape' });

    fireEvent.pointerDown(menu, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    await within(screen.getByRole('banner')).findByRole('button', { name: 'Sign in' });
    panel = await openAssistant();
    expect(within(panel).getByText(/^Hi, I can find films/)).toBeDefined();
    expect(within(panel).queryByRole('link', { name: 'Show ticket' })).toBeNull();
  });

  it('says when the day’s messages are used up', async () => {
    useMessages(50, mock.accounts.byEmail(yasmine?.email ?? '')?.id);
    const panel = await openSignedIn();
    expect(
      await within(panel).findByText(
        'You’ve used today’s 50 messages. You can ask again tomorrow.',
      ),
    ).toBeDefined();
  });
});
