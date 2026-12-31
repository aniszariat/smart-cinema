import { DEMO_CUSTOMERS, DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { scanTicket, tunisToday } from '@smart-cinema/shared';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockPath } from '../../mocks/contract';
import type { SampleTicket } from '../../mocks/server/admin/AdminMock';
import { renderApp, startMockApi } from '../../test/app';
import type { CameraState } from './camera';

/**
 * jsdom has no camera: the camera hook is replaced by one that "reads" the codes a test gives it,
 * the way the real one passes each QR code it sees.
 */
interface FakeCamera {
  state: CameraState;
  read: (code: string) => void;
  retries: number;
}
const camera = vi.hoisted((): FakeCamera => ({
  state: 'running',
  read: (code) => {
    throw new Error(`The camera isn't showing (${code})`);
  },
  retries: 0,
}));
vi.mock('./camera', () => ({
  useQrCamera: (onCode: (code: string) => void) => {
    camera.read = onCode;
    return {
      video: { current: null },
      state: camera.state,
      retry: () => {
        camera.retries += 1;
      },
    };
  },
}));

// Today at 19:00 in Tunis, when Pathé Azur City has shows opening for check-in.
const NOW = Date.parse(`${tunisToday(new Date())}T19:00:00+01:00`);
const { mock, server } = startMockApi({ now: () => NOW });

const vibrate = vi.fn<(pattern: number[]) => boolean>(() => true);
beforeEach(() => {
  camera.state = 'running';
  camera.retries = 0;
  vibrate.mockClear();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
});
afterEach(() => {
  cleanup();
});

function member(key: string) {
  const found = DEMO_STAFF.find((s) => s.key === key);
  if (!found) throw new Error(`No demo staff ${key}`);
  return found;
}

async function openAs(key: string, path = '/en/staff/scan') {
  await mock.signIn(member(key).email, DEMO_STAFF_PASSWORD);
  const view = renderApp(path);
  expect(await screen.findByRole('heading', { level: 1, name: 'Ticket check' })).toBeDefined();
  return view;
}

/** The header's line, each name kept in its own direction. */
const place = (cinema: string, name: string) => `\u2068${cinema}\u2069 · \u2068${name}\u2069`;

function storedUser(key: string) {
  const user = mock.accounts.byEmail(member(key).email);
  if (!user) throw new Error(`No account for ${key}`);
  return user;
}

function ticket(kind: SampleTicket, cinema?: string) {
  const sample = mock.admin.sampleTicket(kind, cinema);
  if (!sample) throw new Error(`No ${kind} ticket at this hour`);
  return sample;
}

function scan(code: string) {
  act(() => {
    camera.read(code);
  });
}

async function result(title: string) {
  return screen.findByRole('heading', { level: 1, name: title });
}

describe('ticket scanner', () => {
  it('lets a valid ticket in once, then says it was used', async () => {
    await openAs('walid');
    expect(screen.getByText(place('Pathé Azur City', 'Walid Mejri'))).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Back office' })).toBeNull();
    expect(screen.getByText('Point the camera at the QR code on the ticket.')).toBeDefined();

    const valid = ticket('valid');
    scan(valid.code);
    expect(await result('Valid ticket')).toBeDefined();
    const alert = within(screen.getByRole('alert'));
    expect(alert.getByText('Let them in: 2 people.')).toBeDefined();
    expect(alert.getByText(/^Today \d\d:\d\d$/)).toBeDefined();
    expect(vibrate).toHaveBeenCalledWith([120]);
    const next = screen.getByRole('button', { name: 'Scan the next ticket' });
    expect(document.activeElement).toBe(next);
    // Checked in by Walid: looked up now, it would be "already used".
    expect(mock.admin.lookup(storedUser('walid'), valid.reference, 'en')).toMatchObject({
      result: 'already_used',
      checkedInBy: 'Walid Mejri',
    });

    fireEvent.click(next);
    expect(await screen.findByText('Last scan: valid · 2 people')).toBeDefined();
    // The ticket is still in front of the camera: it isn't sent again straight away.
    scan(valid.code);
    expect(screen.queryByRole('heading', { name: 'Already used' })).toBeNull();

    // Shown again from the camera screen, without a new vibration.
    vibrate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Last scan: valid/ }));
    expect(await result('Valid ticket')).toBeDefined();
    expect(vibrate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Scan the next ticket' }));

    scan(ticket('already_used').code);
    expect(await result('Already used')).toBeDefined();
    expect(
      screen.getByText(/^This ticket was checked in today at \d\d:\d\d by Walid Mejri\.$/),
    ).toBeDefined();
    expect(vibrate).toHaveBeenLastCalledWith([150, 90, 150]);
  });

  it('shows every other result in red, with what to do', async () => {
    await openAs('walid');
    const expected: [SampleTicket, string, RegExp, string][] = [
      [
        'cancelled',
        'Cancelled ticket',
        /cancelled this booking .* Don’t let them in\./,
        'Last scan: cancelled',
      ],
      [
        'wrong_cinema',
        'Wrong cinema',
        /^This ticket is for .+\. It can’t be used here\.$/,
        'Last scan: wrong cinema',
      ],
      [
        'too_early',
        'Too early',
        /^Entry opens (today|tomorrow) at \d\d:\d\d, 60 minutes/,
        'Last scan: too early',
      ],
      [
        'too_late',
        'Too late',
        /^Entry closed today at \d\d:\d\d, 30 minutes after the start\.$/,
        'Last scan: too late',
      ],
      [
        'unknown',
        'Unknown ticket',
        /^This code isn’t a Smart Cinema ticket\./,
        'Last scan: unknown ticket',
      ],
    ];
    for (const [kind, title, lead, last] of expected) {
      scan(ticket(kind).code);
      expect(await result(title)).toBeDefined();
      expect(screen.getByText(lead)).toBeDefined();
      expect(vibrate).toHaveBeenLastCalledWith([350, 120, 350]);
      fireEvent.click(screen.getByRole('button', { name: 'Scan the next ticket' }));
      expect(await screen.findByText(last)).toBeDefined();
    }
  });

  it('finds a booking by reference and checks it in', async () => {
    await openAs('walid');
    fireEvent.click(screen.getByRole('button', { name: 'Type a booking reference' }));
    const field = await screen.findByLabelText('Booking reference, printed under the QR code');
    expect(document.activeElement).toBe(field);
    const find = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Find booking' }));
    };

    fireEvent.change(field, { target: { value: 'sc-12' } });
    find();
    expect(
      await screen.findByText(
        'A reference looks like SC-7K4Q2M: SC, a dash and 6 letters or numbers.',
      ),
    ).toBeDefined();

    // Another cinema's booking is not found here.
    const elsewhere = ticket('wrong_cinema');
    fireEvent.change(field, { target: { value: elsewhere.reference } });
    find();
    expect(
      await screen.findByText(
        `No booking ${elsewhere.reference} at Pathé Azur City. Check the letters, or ask which cinema the ticket is for.`,
      ),
    ).toBeDefined();

    // Typed without "SC-", in small letters.
    const valid = ticket('valid');
    fireEvent.change(field, { target: { value: valid.reference.slice(3).toLowerCase() } });
    find();
    expect(await screen.findByText('Not checked in yet')).toBeDefined();
    expect(screen.getByText(valid.reference)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Check in 2 people' }));
    expect(await result('Valid ticket')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Type a booking reference' }));

    // A cancelled booking explains itself with the result screen it would show.
    const cancelled = ticket('cancelled');
    fireEvent.change(await screen.findByLabelText(/Booking reference/), {
      target: { value: cancelled.reference },
    });
    find();
    expect(await screen.findByText('Cancelled and refunded')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'See why' }));
    expect(await result('Cancelled ticket')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Scan the next ticket' }));
    // "See why" isn't a scan: the last scan is still the check-in.
    expect(await screen.findByText('Last scan: valid · 2 people')).toBeDefined();
  });

  it('opens the back office for managers, and every cinema for super admins', async () => {
    await openAs('ines');
    expect(screen.getByText(place('Pathé Azur City', 'Ines Gharbi'))).toBeDefined();
    expect(screen.getByRole('link', { name: 'Back office' }).getAttribute('href')).toBe(
      '/en/admin',
    );
    cleanup();

    await openAs('sami');
    expect(screen.getByText(place('All cinemas', 'Sami Haddad'))).toBeDefined();
    // A ticket for any cinema is valid for a super admin.
    scan(ticket('valid', 'pathe-tunis-city').code);
    expect(await result('Valid ticket')).toBeDefined();
    expect(screen.getByText('All cinemas')).toBeDefined();
  });

  it('says why the camera is off, and when the ticket could not be checked', async () => {
    camera.state = 'blocked';
    await openAs('walid');
    expect(screen.getByRole('heading', { name: 'The camera is blocked' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(camera.retries).toBe(1);
    cleanup();

    camera.state = 'insecure';
    await openAs('walid');
    expect(
      screen.getByRole('heading', { name: 'The camera needs a secure connection' }),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    cleanup();

    camera.state = 'running';
    server.use(http.post(`*${mockPath(scanTicket)}`, () => HttpResponse.error()));
    await openAs('walid');
    scan(ticket('valid').code);
    expect(
      await screen.findByText(
        'The ticket couldn’t be checked. Check the connection, then scan it again.',
      ),
    ).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Ticket check' })).toBeDefined();
  });

  it('asks staff to sign in, and tells customers it is for staff', async () => {
    renderApp('/en/staff/scan');
    expect(
      await screen.findByText('Sign in with your staff account to check tickets.'),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: member('walid').email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: DEMO_STAFF_PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ticket check' })).toBeDefined();
    cleanup();

    const customer = DEMO_CUSTOMERS[0];
    if (!customer) throw new Error('No demo customer');
    await mock.signIn(customer.email, DEMO_STAFF_PASSWORD);
    renderApp('/en/staff/scan');
    expect(
      await screen.findByRole('heading', { name: 'This page is for cinema staff' }),
    ).toBeDefined();
  });
});
