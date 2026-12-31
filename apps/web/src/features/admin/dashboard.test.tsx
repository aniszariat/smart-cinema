import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { addDays, tunisToday } from '@smart-cinema/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatDay } from '../../lib/format';
import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openAs(key: string, path = '/en/admin') {
  const member = DEMO_STAFF.find((s) => s.key === key);
  if (!member) throw new Error(`No demo staff ${key}`);
  await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

/** A panel of the page, found by its heading. */
async function panel(name: string) {
  const heading = await screen.findByRole('heading', { level: 2, name });
  const section = heading.closest('section');
  if (!section) throw new Error(`No panel ${name}`);
  return within(section);
}

describe('dashboard', () => {
  it('shows a super admin today against last week, every cinema and tonight', async () => {
    await openAs('sami');
    const today = tunisToday();
    const weekAgo = formatDay(addDays(today, -7), 'en');

    const figures = within(await screen.findByRole('region', { name: 'Key figures' }));
    expect(figures.getByText('Revenue today')).toBeDefined();
    await waitFor(() => {
      expect(
        figures.getAllByText(
          new RegExp(
            `(more than|less than|About the same as|Nothing to compare with on) ${weekAgo}$`,
          ),
        ),
      ).toHaveLength(3);
    });
    expect(figures.getAllByText(/the 7 days before$/).length).toBeGreaterThanOrEqual(1);

    const byCinema = await panel('Revenue by cinema');
    await waitFor(() => {
      expect(byCinema.getAllByRole('listitem')).toHaveLength(6);
    });

    // 14 days, oldest first, each one's amount readable without the chart.
    const perDay = await panel('Revenue per day');
    const chart = await perDay.findByRole('group', { name: 'Revenue per day' });
    const last = `${formatDay(today, 'en')}: `;
    expect(within(chart).getAllByText(/^\w{3} \d{1,2} \w{3}: [\d,]+\sTND$/)).toHaveLength(14);
    fireEvent.focus(chart);
    expect(within(chart).getAllByText(new RegExp(`^${last}`))).toHaveLength(2); // the tooltip too
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    const yesterday = `${formatDay(addDays(today, -1), 'en')}: `;
    expect(within(chart).getAllByText(new RegExp(`^${yesterday}`))).toHaveLength(2);

    const formats = await panel('Popular formats');
    await waitFor(() => {
      expect(formats.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringMatching(/^2D\d+% · [\d,]+$/),
        expect.stringMatching(/^3D/),
        expect.stringMatching(/^IMAX/),
        expect.stringMatching(/^4DX/),
      ]);
    });

    const feedback = await panel('Latest screening feedback');
    await waitFor(() => {
      expect(feedback.getAllByRole('listitem')).toHaveLength(3);
    });
    expect(await feedback.findByRole('link', { name: /^Open the inbox · \d+ new$/ })).toBeDefined();
  });

  it('shows a manager their own cinema only', async () => {
    await openAs('ines');
    expect(await screen.findByText(/^Pathé Azur City · \w+day/)).toBeDefined();
    await screen.findByRole('heading', { level: 2, name: 'Revenue per day' });
    expect(screen.queryByRole('heading', { name: 'Revenue by cinema' })).toBeNull();

    // Tonight's shows, if any are left, are all at Pathé Azur City.
    const tonight = await panel('Occupancy of tonight’s showtimes');
    await waitFor(() => {
      expect(
        tonight.queryByRole('table') ?? tonight.queryByText('No more showtimes today.'),
      ).not.toBeNull();
    });
    for (const row of tonight.queryAllByRole('row').slice(1)) {
      expect(row.textContent).toContain('Pathé Azur City · ');
    }
    expect(tonight.getByRole('link', { name: 'Open the planner' }).getAttribute('href')).toBe(
      '/en/admin/showtimes',
    );
  });
});
