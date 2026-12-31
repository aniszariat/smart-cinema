import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();
const [yasmine, karim] = DEMO_CUSTOMERS;
if (!yasmine || !karim) throw new Error('The demo data has two customers');

afterEach(() => {
  cleanup();
});

/** Types into a field and leaves it; waits for the field, since account pages load lazily. */
async function type(label: string | RegExp, value: string, scope: HTMLElement = document.body) {
  const field = await within(scope).findByLabelText(label);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
}

/** The link of the last email sent to an address, as a path in the app. */
function lastLink(email: string, subject: 'verify' | 'reset' | 'welcome'): string {
  const mail = mock
    .outbox()
    .filter((m) => m.to === email && m.subject === subject)
    .at(-1);
  if (!mail?.link) throw new Error(`No ${subject} email to ${email}`);
  return mail.link;
}

describe('sign-in sheet', () => {
  it('signs in from the header and shows the account menu', async () => {
    renderApp('/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    await type('Email', yasmine.email, sheet);
    await type('Password', DEMO_CUSTOMER_PASSWORD, sheet);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));

    expect(await screen.findByText(`Signed in as ${yasmine.email}`)).toBeDefined();
    const menu = await screen.findByRole('button', { name: 'Account menu, Yasmine Trabelsi' });
    expect(screen.queryByRole('dialog', { name: 'Sign in to continue' })).toBeNull();
    fireEvent.pointerDown(menu, { button: 0, ctrlKey: false });
    const items = await screen.findByRole('menu');
    expect(within(items).getByText(yasmine.email)).toBeDefined();
    expect(within(items).getByRole('menuitem', { name: 'My tickets' })).toBeDefined();

    fireEvent.click(within(items).getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText('You’re signed out.')).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeDefined();
  });

  it('says the email or password is wrong, without saying which', async () => {
    renderApp('/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    await type('Email', yasmine.email, sheet);
    await type('Password', 'not-the-password', sheet);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign in and continue' }));
    const alert = await within(sheet).findByRole('alert');
    expect(alert.textContent).toMatch(/email or password/i);
  });

  it('creates an account and welcomes the new customer', async () => {
    renderApp('/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Sign in to continue' });
    fireEvent.mouseDown(within(sheet).getByRole('tab', { name: 'Create account' }));
    fireEvent.click(within(sheet).getByRole('tab', { name: 'Create account' }));
    await type('First name', 'Leila', sheet);
    await type('Last name', 'Ben Salah', sheet);
    await type('Email', 'leila@example.com', sheet);
    await type('Password', 'a-long-password', sheet);
    fireEvent.click(within(sheet).getByRole('checkbox'));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Create account and continue' }));
    expect(await screen.findByText(/leila@example\.com/)).toBeDefined();
    expect(
      await screen.findByRole('button', { name: 'Account menu, Leila Ben Salah' }),
    ).toBeDefined();
    expect(mock.outbox().some((m) => m.to === 'leila@example.com' && m.subject === 'welcome')).toBe(
      true,
    );
  });

  it('refuses an email that already has an account', async () => {
    renderApp('/en/auth/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    await type('First name', 'Yasmine');
    await type('Last name', 'Again');
    await type('Email', yasmine.email);
    await type('Password', 'a-long-password');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Create your account' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/already/i);
  });
});

describe('session', () => {
  it('stays signed in across a page load (silent refresh)', async () => {
    await mock.signIn(yasmine.email, DEMO_CUSTOMER_PASSWORD);
    renderApp('/en');
    expect(
      await screen.findByRole('button', { name: 'Account menu, Yasmine Trabelsi' }),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('renews an expired access token and repeats the request once', async () => {
    renderApp('/en/auth/signin');
    await type('Email', yasmine.email);
    await type('Password', DEMO_CUSTOMER_PASSWORD);
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sign in' }));
    await screen.findByRole('button', { name: 'Account menu, Yasmine Trabelsi' });
    mock.accounts.expireAccessTokens();
    // A request that needs the account: the theme saved to the profile.
    fireEvent.click(screen.getByRole('button', { name: /light theme|dark theme/i }));
    await waitFor(() => {
      expect(mock.accounts.byEmail(yasmine.email)?.theme).toBe('light');
    });
    expect(screen.getByRole('button', { name: 'Account menu, Yasmine Trabelsi' })).toBeDefined();
  });

  it('shows the visitor signed out once the session has ended', async () => {
    await mock.signIn(yasmine.email, DEMO_CUSTOMER_PASSWORD);
    renderApp('/en');
    await screen.findByRole('button', { name: 'Account menu, Yasmine Trabelsi' });
    // Signed out elsewhere: the access token and the refresh cookie both stop working.
    mock.accounts.expireAccessTokens();
    mock.accounts.signOut(null);
    fireEvent.click(screen.getByRole('button', { name: /light theme|dark theme/i }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeDefined();
  });
});

describe('account pages', () => {
  it('goes back to the page it was asked for after signing in', async () => {
    const { router } = renderApp('/en/auth/signin?next=%2Fen%2Ffilms');
    await type('Email', yasmine.email);
    await type('Password', DEMO_CUSTOMER_PASSWORD);
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/films');
    });
  });

  it('never sends the visitor to another site after signing in', async () => {
    const { router } = renderApp('/en/auth/signin?next=https%3A%2F%2Fevil.example');
    await type('Email', yasmine.email);
    await type('Password', DEMO_CUSTOMER_PASSWORD);
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en');
    });
  });

  it('resets a forgotten password with the emailed link, once', async () => {
    renderApp('/en/auth/forgot');
    await type('Email', yasmine.email);
    fireEvent.click(await screen.findByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeDefined();
    const link = lastLink(yasmine.email, 'reset').replace(/^\/[a-z]{2}\//, '/en/');
    cleanup();

    renderApp(link);
    await type('New password', 'a-brand-new-password');
    fireEvent.click(await screen.findByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeDefined();
    await expect(mock.signIn(yasmine.email, 'a-brand-new-password')).resolves.toBeDefined();
    cleanup();

    renderApp(link);
    await type('New password', 'yet-another-password');
    fireEvent.click(await screen.findByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('heading', { name: 'This link has expired' })).toBeDefined();
  });

  it('answers the same for an email without an account', async () => {
    renderApp('/en/auth/forgot');
    await type('Email', 'nobody@example.com');
    fireEvent.click(await screen.findByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeDefined();
    expect(mock.outbox().some((m) => m.to === 'nobody@example.com')).toBe(false);
  });

  it('confirms an email address from its link', async () => {
    await mock.signIn(karim.email, DEMO_CUSTOMER_PASSWORD);
    const user = mock.accounts.byEmail(karim.email);
    if (!user) throw new Error('Karim exists');
    mock.accounts.resendVerification(user);
    const link = lastLink(karim.email, 'verify').replace(/^\/[a-z]{2}\//, '/en/');
    renderApp(link);
    expect(await screen.findByRole('heading', { name: 'Email confirmed' })).toBeDefined();
    expect(mock.accounts.byEmail(karim.email)?.verified).toBe(true);
  });

  it('says when a confirmation link no longer works', async () => {
    renderApp('/en/auth/verify?token=not-a-real-token');
    expect(await screen.findByRole('heading', { name: 'This link has expired' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Sign in to get a new link' })).toBeDefined();
  });
});
