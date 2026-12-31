import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

// The mock keeps back-office changes for the whole file.
const { mock } = startMockApi();

afterEach(() => {
  cleanup();
});

function member(key: string) {
  const found = DEMO_STAFF.find((s) => s.key === key);
  if (!found) throw new Error(`No demo staff ${key}`);
  return found;
}

async function openAs(key: string, path: string) {
  await mock.signIn(member(key).email, DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

const section = (name: string) => within(screen.getByRole('region', { name }));

describe('staff', () => {
  it('lets a manager invite door staff to her cinema', async () => {
    await openAs('ines', '/en/admin/staff');
    expect(await screen.findByRole('heading', { level: 1, name: 'Door staff' })).toBeDefined();
    const team = within(await screen.findByRole('region', { name: 'Team' }));
    expect(await team.findByText('Walid Mejri')).toBeDefined();
    // Only her cinema's door staff, and nobody still waiting for a password.
    expect(team.queryByText('Sarra Khemiri')).toBeNull();
    expect(team.queryByText('Rim Jebali')).toBeNull();
    expect(section('Waiting for a password').getByText('Rim Jebali')).toBeDefined();

    const form = within(screen.getByRole('form', { name: 'Invite door staff' }));
    expect(form.getByText('Door staff · Pathé Azur City')).toBeDefined();
    fireEvent.change(form.getByLabelText('First name'), { target: { value: 'Amira' } });
    fireEvent.change(form.getByLabelText('Last name'), { target: { value: 'Ben Salem' } });
    // An address that already has an account.
    fireEvent.change(form.getByLabelText('Email'), { target: { value: member('walid').email } });
    fireEvent.click(form.getByRole('button', { name: 'Send invitation' }));
    expect(await form.findByText('This email already has an account.')).toBeDefined();

    fireEvent.change(form.getByLabelText('Email'), {
      target: { value: 'amira.bensalem@example.com' },
    });
    expect(form.queryByText('This email already has an account.')).toBeNull();
    fireEvent.click(form.getByRole('button', { name: 'Send invitation' }));
    expect(await screen.findByText('Invitation sent to amira.bensalem@example.com.')).toBeDefined();
    expect(await section('Waiting for a password').findByText('Amira Ben Salem')).toBeDefined();
    expect(form.getByLabelText<HTMLInputElement>('Email').value).toBe('');
    const email = mock.accounts.outbox.at(-1);
    expect(email?.to).toBe('amira.bensalem@example.com');
    expect(email?.subject).toBe('invite');
  });

  it('turns door staff off and on, and sends an invitation again', async () => {
    await openAs('ines', '/en/admin/staff');
    const team = within(await screen.findByRole('region', { name: 'Team' }));
    fireEvent.click(await team.findByRole('button', { name: 'Turn off Salma Gharsallah' }));
    expect(
      await screen.findByText(
        'Salma Gharsallah can no longer sign in. Their past check-ins stay in the history.',
      ),
    ).toBeDefined();
    fireEvent.click(await team.findByRole('button', { name: 'Turn on Salma Gharsallah' }));
    expect(await screen.findByText('Salma Gharsallah can sign in again.')).toBeDefined();

    // Aziz's link has expired.
    const waiting = section('Waiting for a password');
    const row = waiting.getByText('Aziz Chaabane').closest('tr');
    if (!row) throw new Error('No row for Aziz');
    expect(within(row).getByText('Expired')).toBeDefined();
    fireEvent.click(
      within(row).getByRole('button', { name: 'Send the invitation to Aziz Chaabane again' }),
    );
    expect(
      await screen.findByText(
        `A new link was sent to ${member('aziz').email}. The old one no longer works.`,
      ),
    ).toBeDefined();
    await waitFor(() => {
      expect(within(row).queryByText('Expired')).toBeNull();
    });
    expect(within(row).getByText(/^Valid until /)).toBeDefined();
  });

  it('lets a super admin choose the role and the cinema', async () => {
    await openAs('sami', '/en/admin/staff');
    expect(await screen.findByRole('heading', { level: 1, name: 'Staff' })).toBeDefined();
    const team = within(await screen.findByRole('region', { name: 'Team' }));
    expect(await team.findByText('Ines Gharbi')).toBeDefined();
    expect(team.getByText('Sarra Khemiri')).toBeDefined();
    const form = within(screen.getByRole('form', { name: 'Invite staff' }));
    expect(form.getByLabelText('Role')).toBeDefined();
    expect(form.getByLabelText('Cinema')).toBeDefined();
  });
});

describe('audit log', () => {
  it('lists every change, newest first, with the changed fields', async () => {
    const sami = mock.accounts.byEmail(member('sami').email);
    if (!sami) throw new Error('No Sami');
    // A change with fields: 15 minutes of cleaning at Ciné Jamil.
    const jamil = mock.catalogue.cinemaBySlug.get('cine-jamil');
    if (!jamil) throw new Error('No Ciné Jamil');
    const { demo } = jamil;
    mock.admin.updateCinema(
      sami,
      jamil.id,
      {
        name: demo.name,
        citySlug: demo.city,
        address: demo.address,
        phone: demo.phone,
        latitude: demo.latitude,
        longitude: demo.longitude,
        preshowMinutes: demo.preshowMinutes,
        cleaningMinutes: demo.cleaningMinutes + 5,
        isActive: true,
      },
      'en',
    );
    const log = mock.admin.auditLog(sami, { page: 1, pageSize: 20 });
    await openAs('sami', '/en/admin/audit');
    expect(
      await screen.findByText(
        `Entries 1–${String(log.items.length)} of ${log.total.toLocaleString('en')}`,
      ),
    ).toBeDefined();
    const entries = within(screen.getByRole('region', { name: 'Entries' }));
    expect(entries.getByText('Changed the details of Ciné Jamil')).toBeDefined();
    const toggle = entries.getAllByRole('button', { name: /^Show the changes: / })[0];
    if (!toggle) throw new Error('No toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(entries.getByRole('columnheader', { name: 'Before' })).toBeDefined();
    const row = entries.getByText('Cleaning').closest('tr');
    if (!row) throw new Error('No cleaning row');
    expect(within(row).getByText(`${String(demo.cleaningMinutes)} min`)).toBeDefined();
    expect(within(row).getByText(`${String(demo.cleaningMinutes + 5)} min`)).toBeDefined();

    // Filtering by type keeps only that type.
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'staff' } });
    await waitFor(() => {
      expect(screen.getAllByText('Staff', { selector: 'td *' }).length).toBeGreaterThan(0);
    });
  });

  it('is for super admins only', async () => {
    await openAs('ines', '/en/admin/audit');
    expect(await screen.findByRole('link', { name: 'Go to the dashboard' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 1, name: 'Audit log' })).toBeNull();
  });
});
