import { DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMERS } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { StoredUser } from '../../mocks/server/accounts';
import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();
const [yasmine, karim] = DEMO_CUSTOMERS;
if (!yasmine || !karim) throw new Error('The demo data has two customers');

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
});

function account(email: string): StoredUser {
  const user = mock.accounts.byEmail(email);
  if (!user) throw new Error(`No account for ${email}`);
  return user;
}

async function openAccount(email = yasmine?.email ?? '') {
  await mock.signIn(email, DEMO_CUSTOMER_PASSWORD);
  const view = renderApp('/en/account');
  await screen.findByRole('heading', { level: 1, name: 'Account' });
  return view;
}

function section(name: string) {
  return within(screen.getByRole('region', { name }));
}

describe('account page', () => {
  it('saves the name, and checks it first', async () => {
    await openAccount();
    const profile = section('Profile');
    expect(profile.getByText(yasmine.email)).toBeDefined();
    expect(profile.getByText('Confirmed')).toBeDefined();

    const first = profile.getByLabelText('First name');
    fireEvent.change(first, { target: { value: ' ' } });
    fireEvent.click(profile.getByRole('button', { name: 'Save changes' }));
    expect(profile.getByText('Fill in this field.')).toBeDefined();

    fireEvent.change(first, { target: { value: 'Yas' } });
    fireEvent.click(profile.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Account menu, Yas Trabelsi' })).toBeDefined();
    expect(account(yasmine.email).firstName).toBe('Yas');
  });

  it('saves the theme and language to the profile', async () => {
    await openAccount();
    const prefs = section('Preferences');
    fireEvent.click(prefs.getByRole('button', { name: 'Light' }));
    expect(prefs.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => {
      expect(account(yasmine.email).theme).toBe('light');
    });

    fireEvent.change(prefs.getByLabelText('Language'), { target: { value: 'de' } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Konto' })).toBeDefined();
    await waitFor(() => {
      expect(account(yasmine.email).language).toBe('de');
    });
  });

  it('sends payment codes by SMS only with a mobile number (A-07)', async () => {
    await openAccount(karim.email);
    const prefs = section('Preferences');
    const byEmail = prefs.getByRole('radio', { name: /^Email/ });
    expect(byEmail).toHaveProperty('checked', true);
    fireEvent.click(prefs.getByRole('radio', { name: 'SMS' }));
    fireEvent.click(prefs.getByRole('button', { name: 'Save payment codes' }));
    expect(prefs.getByText('Enter your 8-digit mobile number.')).toBeDefined();
    const phone = prefs.getByLabelText('Mobile number');
    expect(document.activeElement).toBe(phone);

    fireEvent.change(phone, { target: { value: '98 12a3456' } });
    expect(phone).toHaveProperty('value', '98123456');
    // The error goes as soon as the number is right.
    expect(prefs.queryByText('Enter your 8-digit mobile number.')).toBeNull();
    fireEvent.click(prefs.getByRole('button', { name: 'Save payment codes' }));
    expect(
      await screen.findByText('Saved. Payment codes now go by SMS to \u2066+216 98 123 456\u2069.'),
    ).toBeDefined();
    expect(account(karim.email)).toMatchObject({
      phone: '+21698123456',
      paymentCodeChannel: 'sms',
    });

    fireEvent.click(byEmail);
    fireEvent.change(phone, { target: { value: '' } });
    fireEvent.click(prefs.getByRole('button', { name: 'Save payment codes' }));
    expect(await screen.findByText(`Saved. Payment codes now go to ${karim.email}.`)).toBeDefined();
    expect(account(karim.email)).toMatchObject({ phone: null, paymentCodeChannel: 'email' });
  });

  it('saves favourite genres', async () => {
    await openAccount();
    const genres = section('Favourite genres');
    const sciFi = await genres.findByRole('button', { name: 'Sci-fi' });
    expect(sciFi.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(genres.getByRole('button', { name: 'Comedy' }));
    fireEvent.click(sciFi);
    fireEvent.click(genres.getByRole('button', { name: 'Save genres' }));
    expect(await screen.findByText('Favourite genres saved.')).toBeDefined();
    expect([...account(yasmine.email).genres].sort()).toEqual(['comedy', 'thriller']);
  });

  it('changes the password after checking the current one', async () => {
    await openAccount();
    const password = section('Password');
    fireEvent.change(password.getByLabelText('Current password'), {
      target: { value: 'not-my-password' },
    });
    fireEvent.change(password.getByLabelText('New password'), {
      target: { value: 'a-brand-new-password' },
    });
    fireEvent.click(password.getByRole('button', { name: 'Change password' }));
    expect(
      await password.findByText('Your current password is incorrect. Check it and try again.'),
    ).toBeDefined();

    fireEvent.change(password.getByLabelText('Current password'), {
      target: { value: DEMO_CUSTOMER_PASSWORD },
    });
    fireEvent.click(password.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Password changed.')).toBeDefined();
    await waitFor(() => {
      expect(password.getByLabelText<HTMLInputElement>('Current password').value).toBe('');
    });
    await expect(mock.signIn(yasmine.email, 'a-brand-new-password')).resolves.toBeDefined();
  });

  it('refuses to delete an account with an upcoming booking', async () => {
    await openAccount();
    const remove = section('Delete account');
    expect(
      await remove.findByText(
        'You have upcoming bookings. Cancel them, or wait until after the show, before deleting your account.',
      ),
    ).toBeDefined();
    expect(remove.getByRole('link', { name: 'See my tickets' }).getAttribute('href')).toBe(
      '/en/bookings',
    );
    expect(remove.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  it('deletes the account with the password, then signs out', async () => {
    await openAccount(karim.email);
    const remove = section('Delete account');
    const open = await remove.findByRole('button', { name: 'Delete account' });
    await waitFor(() => {
      expect(open.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(open);
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete your account?' });
    // The safe choice has the focus.
    expect(document.activeElement?.textContent).toBe('Keep account');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(within(dialog).getByText('Fill in this field.')).toBeDefined();
    fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'wrong-one' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(
      await within(dialog).findByText(
        'Your current password is incorrect. Check it and try again.',
      ),
    ).toBeDefined();

    fireEvent.change(within(dialog).getByLabelText('Password'), {
      target: { value: DEMO_CUSTOMER_PASSWORD },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByText('Your account is deleted.')).toBeDefined();
    expect(
      within(screen.getByRole('banner')).getByRole('button', { name: 'Sign in' }),
    ).toBeDefined();
    expect(mock.accounts.byEmail(karim.email)).toBeUndefined();
  });

  it('asks a signed-out visitor to sign in first', async () => {
    renderApp('/en/account');
    expect(await screen.findByText('Sign in to manage your account.')).toBeDefined();
  });
});
