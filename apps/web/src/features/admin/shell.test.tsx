import { DEMO_CUSTOMERS, DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();

afterEach(() => {
  cleanup();
});

function email(key: string): string {
  const member = DEMO_STAFF.find((s) => s.key === key);
  if (!member) throw new Error(`No demo staff ${key}`);
  return member.email;
}

async function openAs(key: string, path = '/en/admin') {
  await mock.signIn(email(key), DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

function menu(name = 'Back office') {
  const [nav] = screen.getAllByRole('navigation', { name });
  if (!nav) throw new Error('No back-office menu');
  return within(nav);
}

describe('back-office shell', () => {
  it('shows a super admin every cinema and the administration pages', async () => {
    await openAs('sami');
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeDefined();
    const nav = menu();
    for (const name of ['Films', 'Cinemas', 'Staff', 'Audit log']) {
      expect(nav.getByRole('link', { name })).toBeDefined();
    }
    expect(nav.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page');

    const switcher = screen.getByLabelText('Cinema');
    await waitFor(() => {
      expect(within(switcher).getAllByRole('option')).toHaveLength(7);
    });
    expect((switcher as HTMLSelectElement).value).toBe('');
    const azur = within(switcher).getByRole('option', { name: 'Pathé Azur City' });
    fireEvent.change(switcher, { target: { value: (azur as HTMLOptionElement).value } });
    expect(JSON.parse(localStorage.getItem('sc-admin') ?? '{}')).toEqual({
      cinemaId: (azur as HTMLOptionElement).value,
    });
    expect(
      screen.getByRole('button', { name: 'Account menu, Sami Haddad, Super admin' }),
    ).toBeDefined();
  });

  it('keeps a manager to their own cinema, with a badge for new feedback', async () => {
    await openAs('ines');
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    const nav = menu();
    expect(nav.queryByRole('link', { name: 'Films' })).toBeNull();
    expect(nav.queryByRole('link', { name: 'Audit log' })).toBeNull();
    expect(nav.getByRole('link', { name: 'Door staff' })).toBeDefined();
    const azur = mock.catalogue.cinemaBySlug.get('pathe-azur-city');
    expect(nav.getByRole('link', { name: 'Screens and prices' }).getAttribute('href')).toBe(
      `/en/admin/cinemas/${azur?.id ?? ''}`,
    );
    expect(screen.queryByLabelText('Cinema')).toBeNull();
    expect(screen.getByText('Your cinema')).toBeDefined();
    expect(screen.getByText('Pathé Azur City')).toBeDefined();
    expect(
      await nav.findByRole('link', { name: /^Screening feedback, \d+ new reviews?$/ }),
    ).toBeDefined();
  });

  it('tells a manager when a page is not part of their role', async () => {
    await openAs('ines', '/en/admin/films');
    expect(
      await screen.findByRole('heading', { name: "This page isn't part of your role" }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: 'Go to the dashboard' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeDefined();
  });

  it('asks for a staff sign-in, without offering to create an account', async () => {
    renderApp('/en/admin');
    expect(
      await screen.findByText('Sign in with your staff account to open the back office.'),
    ).toBeDefined();
    expect(screen.queryByRole('link', { name: /create one/i })).toBeNull();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: email('mourad') } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: DEMO_STAFF_PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeDefined();
    expect(screen.getByText('Pathé Tunis City')).toBeDefined();
  });

  it('sends door staff to the scanner and tells customers it is for staff', async () => {
    const { router } = await openAs('walid');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/staff/scan');
    });
    cleanup();
    const customer = DEMO_CUSTOMERS[0];
    if (!customer) throw new Error('No demo customer');
    await mock.signIn(customer.email, DEMO_STAFF_PASSWORD);
    renderApp('/en/admin');
    expect(
      await screen.findByRole('heading', { name: 'This page is for cinema staff' }),
    ).toBeDefined();
  });

  it('collapses the menu to icons and remembers it', async () => {
    await openAs('sami');
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    fireEvent.click(menu().getByRole('button', { name: 'Collapse the menu' }));
    expect(menu().getByRole('button', { name: 'Expand the menu' })).toBeDefined();
    expect(menu().getByRole('link', { name: 'Reports' })).toBeDefined();
    expect(JSON.parse(localStorage.getItem('sc-admin') ?? '{}')).toEqual({ collapsed: true });
  });

  it('works in Arabic, right to left', async () => {
    await openAs('ines', '/ar/admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'لوحة التحكم' })).toBeDefined();
    expect(document.documentElement.dir).toBe('rtl');
    expect(menu('لوحة الإدارة').getByRole('link', { name: 'موظفو الاستقبال' })).toBeDefined();
  });
});
