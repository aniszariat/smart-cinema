import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import { addDays, tunisToday } from '@smart-cinema/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderApp, startMockApi } from '../../test/app';

const { mock } = startMockApi();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openAs(key: string, path: string) {
  const member = DEMO_STAFF.find((s) => s.key === key);
  if (!member) throw new Error(`No demo staff ${key}`);
  await mock.signIn(member.email, DEMO_STAFF_PASSWORD);
  return renderApp(path);
}

async function panel(name: string) {
  const heading = await screen.findByRole('heading', { level: 2, name });
  const section = heading.closest('section');
  if (!section) throw new Error(`No panel ${name}`);
  return within(section);
}

const today = tunisToday();
const lastWeek = `from=${addDays(today, -6)}&to=${today}`;

describe('reports', () => {
  it('filters a super admin’s reports by period, cinema and film', async () => {
    const { router } = await openAs('sami', `/en/admin/reports?${lastWeek}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeDefined();
    const ranges = within(screen.getByRole('group', { name: 'Quick ranges' }));
    expect(ranges.getByRole('button', { name: 'Last 7 days' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    const perCinema = await panel('Revenue per cinema');
    const table = await perCinema.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(8); // header, 6 cinemas, total
    expect(within(table).getByRole('rowheader', { name: 'All cinemas' })).toBeDefined();

    // One film: the per-film table has that film alone.
    const film = screen.getByLabelText('Film');
    await waitFor(() => {
      expect(within(film).getAllByRole('option').length).toBeGreaterThan(10);
    });
    const dune = within(film).getByRole<HTMLOptionElement>('option', { name: 'Dune: Part Two' });
    fireEvent.change(film, { target: { value: dune.value } });
    expect(router.state.location.search).toContain(`film=${dune.value}`);
    const perFilm = await panel('Revenue per film');
    await waitFor(() => {
      expect(perFilm.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
        'Dune: Part Two',
      ]);
    });

    // One cinema, the top bar's too: no per-cinema table, no grouping by cinema.
    const cinema = screen.getAllByLabelText('Cinema')[1] as HTMLSelectElement;
    const sousse = within(cinema).getByRole<HTMLOptionElement>('option', { name: 'Pathé Sousse' });
    fireEvent.change(cinema, { target: { value: sousse.value } });
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Revenue per cinema' })).toBeNull();
    });
    expect((screen.getAllByLabelText('Cinema')[0] as HTMLSelectElement).value).toBe(sousse.value);
    const occupancy = await panel('Occupancy');
    expect(occupancy.getByRole('radio', { name: 'By film' })).toBeDefined();
    expect(occupancy.queryByRole('radio', { name: 'By cinema' })).toBeNull();
    fireEvent.click(occupancy.getByRole('radio', { name: 'By showtime' }));
    await waitFor(() => {
      for (const row of occupancy.getAllByRole('rowheader')) {
        expect(row.textContent).toMatch(/^Dune: Part Two · Pathé Sousse · /);
      }
    });
    expect(occupancy.getAllByText(/^\d+ of \d+ seats$/).length).toBeGreaterThan(0);
  });

  it('explains a period it can’t report on', async () => {
    await openAs('sami', `/en/admin/reports?${lastWeek}`);
    const to = await screen.findByLabelText('To');
    fireEvent.change(to, { target: { value: addDays(today, -10) } });
    expect(
      await screen.findByText('The end is before the start. Pick a later date.'),
    ).toBeDefined();
    expect(to.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'This month' }));
    expect(screen.queryByText('The end is before the start. Pick a later date.')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('To').value).toBe(today);
  });

  it('locks a manager’s reports to their cinema', async () => {
    await openAs('mourad', `/en/admin/reports?${lastWeek}`);
    const perFilm = await panel('Revenue per film');
    await perFilm.findByRole('table');
    expect(screen.queryByLabelText('Cinema')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Revenue per cinema' })).toBeNull();
    const feedback = await panel('Screening feedback by screen');
    await waitFor(() => {
      expect(
        feedback.queryByRole('table') ??
          feedback.queryByText('No screening feedback in this period.'),
      ).not.toBeNull();
    });
    for (const row of feedback.queryAllByRole('rowheader')) {
      expect(row.textContent).toMatch(/^Pathé Tunis City · /);
    }
  });

  it('exports a report as a CSV file named after its period', async () => {
    const saved: { name: string; blob: Blob }[] = [];
    const blobs = new Map<string, Blob>();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (blob: Blob) => {
          const url = `blob:${blobs.size}`;
          blobs.set(url, blob);
          return url;
        },
        revokeObjectURL: () => undefined,
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const blob = blobs.get(this.href);
      if (blob) saved.push({ name: this.download, blob });
    });

    await openAs('sami', `/en/admin/reports?${lastWeek}`);
    const button = await screen.findByRole('button', { name: 'Export CSV' });
    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revenue' }));
    await waitFor(() => {
      expect(saved).toHaveLength(1);
    });
    expect(saved[0]?.name).toBe(`revenue-${addDays(today, -6)}-${today}.csv`);
    const text = await saved[0]?.blob.text();
    const lines = text?.trim().split(/\r?\n/) ?? [];
    expect(lines[0]).toMatch(/^[a-z_]+(,[a-z_]+)+$/);
    expect(lines.length).toBeGreaterThan(2);
  });
});
