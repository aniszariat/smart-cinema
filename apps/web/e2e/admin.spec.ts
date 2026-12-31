import { expect, test, type Page } from '@playwright/test';

import { sampleTicket, signInAs, tunisDay } from './staff';

/**
 * The back office against the mock API (docs/07 F3), in English: a manager kept to their own
 * cinema, the planner's overlap messages (the page's own check, then the server's for repeated
 * showtimes), and a seat layout saved as a new version. Each test opens a fresh browser profile,
 * so the mock's back office starts from the demo data every time.
 */

test.use({ locale: 'en-GB' });

/** The back office's menu (the sidebar; below 1024 px the drawer has the same one). */
function menu(page: Page) {
  return page.getByRole('navigation', { name: 'Back office' }).first();
}

/** A showtime of a cinema, from the customer site's cinema page. */
async function showtimeOf(page: Page, cinemaSlug: string): Promise<string> {
  await page.goto(`/en/cinemas/${cinemaSlug}`);
  const href = await page.locator('main a[href*="/showtimes/"]').first().getAttribute('href');
  const id = /\/showtimes\/([^/]+)\//.exec(href ?? '')?.[1];
  if (!id) throw new Error(`No showtime at ${cinemaSlug}`);
  return id;
}

/** A panel of a back-office page, by its heading. */
function panel(page: Page, name: string) {
  return page.locator('section', { has: page.getByRole('heading', { level: 2, name }) });
}

test('a manager sees only their own cinema', async ({ page }) => {
  const own = await showtimeOf(page, 'pathe-azur-city');
  const elsewhere = await showtimeOf(page, 'pathe-tunis-city');

  await page.goto('/en/admin');
  await signInAs(page, 'ines');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('Your cinema', { exact: true })).toBeVisible();
  await expect(page.getByText('Pathé Azur City', { exact: true }).first()).toBeVisible();
  // No cinema switcher, and none of the super admin's pages in the menu.
  await expect(page.getByLabel('Cinema', { exact: true })).toHaveCount(0);
  await expect(menu(page).getByRole('link', { name: 'Showtimes', exact: true })).toBeVisible();
  for (const name of ['Films', 'Cinemas', 'Audit log']) {
    await expect(menu(page).getByRole('link', { name, exact: true })).toHaveCount(0);
  }

  // The planner offers the cinema's own screens, as its page lists them, and no others.
  await menu(page).getByRole('link', { name: 'Screens and prices', exact: true }).click();
  // The screens table: its rows link to their seat layout (the price list has rows too).
  const screenRows = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: /seat layout/i }) })
    .getByRole('rowheader');
  await expect(screenRows.first()).toBeVisible();
  const screens = (await screenRows.allInnerTexts()).map((name) => name.trim());
  await menu(page).getByRole('link', { name: 'Showtimes', exact: true }).click();
  await page.getByRole('button', { name: 'New showtime' }).click();
  const choice = page
    .getByRole('complementary', { name: 'New showtime' })
    .getByLabel('Screen', { exact: true });
  await expect(choice.locator('option').nth(1)).toBeAttached();
  await expect(choice.locator('optgroup')).toHaveCount(0);
  const offered = await choice.locator('option').allInnerTexts();
  expect(offered.slice(1).map((name) => name.trim())).toEqual(screens);

  // Bookings: the cinema's own are found by reference, another cinema's are not.
  const mine = await sampleTicket(page, 'cancelled');
  const theirs = await sampleTicket(page, 'cancelled', 'pathe-tunis-city');
  await menu(page).getByRole('link', { name: 'Bookings', exact: true }).click();
  const search = page.getByLabel('Search', { exact: true });
  await search.fill(mine.reference);
  await expect(page.getByRole('heading', { level: 2, name: mine.reference })).toBeVisible();
  await search.fill(theirs.reference);
  await expect(page.getByText('No bookings match.')).toBeVisible();

  // The cinema's own showtime opens; another cinema's doesn't exist in this back office.
  await page.goto(`/en/admin/showtimes/${own}`);
  await expect(page.getByRole('group', { name: 'Seat map' })).toBeVisible();
  await page.goto(`/en/admin/showtimes/${elsewhere}`);
  await expect(page.getByRole('heading', { name: 'Showtime not found' })).toBeVisible();

  // A super admin's page says it isn't part of the role.
  await page.goto('/en/admin/audit');
  await expect(
    page.getByRole('heading', { name: "This page isn't part of your role" }),
  ).toBeVisible();
});

test('the planner names the showtime a new one clashes with, and the days the server finds taken', async ({
  page,
}) => {
  await page.goto(`/en/admin/showtimes?date=${tunisDay(1)}`);
  await signInAs(page, 'ines');

  // A showtime already planned tomorrow: "Film, Salle 3, 14:00 to 16:45, 12 of 120 people booked".
  const timeline = page.getByRole('region', { name: 'Day timeline' });
  const planned = timeline.getByRole('link', { name: / people booked$/ }).first();
  const label = (await planned.getAttribute('aria-label')) ?? '';
  const found = /^(.+), ([^,]+), (\d\d:\d\d) to (\d\d:\d\d), \d+ of \d+ people booked$/.exec(label);
  if (!found) throw new Error(`Unexpected showtime label: ${label}`);
  const [, title = '', screenName = '', start = '', end = ''] = found;

  await page.getByRole('button', { name: 'New showtime' }).click();
  const form = page.getByRole('complementary', { name: 'New showtime' });
  const film = form.getByLabel('Film', { exact: true });
  const filmValue = await film.locator('option', { hasText: title }).first().getAttribute('value');
  await film.selectOption(filmValue ?? '');
  await form.getByLabel('Screen', { exact: true }).selectOption({ label: screenName });
  await expect(form.getByLabel('Format', { exact: true })).not.toHaveValue('');
  const startField = form.getByLabel('Start', { exact: true });
  await startField.fill(start);
  await expect(form.getByText(`Clashes with ${title}, ${start}–${end}`)).toBeVisible();
  await expect(form.getByText('Pick another start time or screen.')).toBeVisible();
  // The page refuses it before asking the server, and sends the focus back to the start time.
  await form.getByRole('button', { name: 'Create showtime' }).click();
  await expect(startField).toBeFocused();

  // Five evenings on a quiet day 40 days ahead…
  const dateField = form.getByLabel('Date', { exact: true });
  const untilField = form.getByLabel('Until', { exact: true });
  await dateField.fill(tunisDay(40));
  await startField.fill('20:00');
  await expect(form.getByText(`${screenName} is free, cleaning included.`)).toBeVisible();
  await untilField.fill(tunisDay(44));
  await form.getByRole('button', { name: 'Create 5 showtimes' }).click();
  await expect(
    page.getByText(`5 showtimes of ${title} added to ${screenName}.`, { exact: true }),
  ).toBeVisible();

  // …then four from the day before: the first day is free, so only the server sees the others.
  await dateField.fill(tunisDay(39));
  await startField.fill('20:00');
  await expect(form.getByText(`${screenName} is free, cleaning included.`)).toBeVisible();
  await untilField.fill(tunisDay(42));
  await form.getByRole('button', { name: 'Create 4 showtimes' }).click();
  await expect(form.getByText(`${screenName} isn’t free on every day:`)).toBeVisible();
  await expect(form.getByText(/^.+: .+, 20:00–\d\d:\d\d$/)).toHaveCount(3);
});

test('a super admin saves a seat layout as a new version, kept after a reload', async ({
  page,
}) => {
  await page.goto('/en/admin/cinemas');
  await signInAs(page, 'sami');
  await page.getByRole('link', { name: /^Ciné Jamil / }).click();
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Salle 2', exact: true }) })
    .getByRole('link', { name: 'Edit seat layout' })
    .click();

  const heading = page.getByRole('heading', { level: 1, name: 'Seat layout · Salle 2' });
  await expect(heading).toBeVisible();
  const save = page.getByRole('button', { name: 'Save as new version' });
  await expect(save).toBeDisabled();
  const grid = page.getByRole('group', { name: 'Seat grid' });
  const rowA = grid.getByRole('button', { name: /^Row A, seat \d+, standard$/ });
  const seatsInA = await rowA.count();
  expect(seatsInA).toBeGreaterThan(3);

  // The eraser dragged across the first three seats of row A, with the mouse.
  await page.getByRole('radio', { name: 'Eraser' }).click();
  const centres = await Promise.all(
    [0, 1, 2].map(async (index) => {
      const box = await rowA.nth(index).boundingBox();
      if (!box) throw new Error('Seat not on screen');
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }),
  );
  const [first, second, third] = centres;
  if (!first || !second || !third) throw new Error('No seats');
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(second.x, second.y, { steps: 4 });
  await page.mouse.move(third.x, third.y, { steps: 4 });
  await page.mouse.up();
  await expect(rowA).toHaveCount(seatsInA - 3);
  const unsaved = page.getByText(/^Unsaved changes\. Version 1 had \d+ people\.$/);
  const people = Number(/had (\d+) people/.exec(await unsaved.innerText())?.[1]);

  await save.click();
  await expect(
    page.getByText(/^Saved as version 2\. Showtimes you create on Salle 2 from now on use it\./),
  ).toBeVisible();
  await expect(panel(page, 'Versions').getByText('Version 2 · current')).toBeVisible();
  await expect(save).toBeDisabled();

  // The mock keeps the back office's changes in the browser, as the server will in its database.
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(panel(page, 'Versions').getByText('Version 2 · current')).toBeVisible();
  await expect(rowA).toHaveCount(seatsInA - 3);
  await expect(panel(page, 'Capacity')).toContainText(String(people - 3));
});
