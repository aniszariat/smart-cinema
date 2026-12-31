import { expect, test, type Page } from '@playwright/test';

import { LANGS, messages, pattern, text } from './messages';

/**
 * The customer journey against the mock API (docs/07 F2), once in each language: a guest holds two
 * seats, creates an account at checkout, pays with the test card and the emailed code, finds the
 * ticket in My tickets and cancels it. Every
 * label comes from the app's own translation files, so the run also checks that each step is
 * translated. Simulated visitors are off so seats only change when the test changes them.
 */

/** The code of the last message the mock API "sent" (its outbox, docs/02 §8.3). */
async function lastCode(page: Page): Promise<string> {
  const code = await page.evaluate(() => {
    const controls = (window as { scMock?: { outbox?: readonly { code?: string }[] } }).scMock;
    return controls?.outbox?.at(-1)?.code ?? '';
  });
  expect(code).toMatch(/^\d{6}$/);
  return code;
}

async function mockSettings(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('sc-mock', JSON.stringify({ visitors: false }));
  });
}

for (const lang of LANGS) {
  test.describe(`in ${lang}`, () => {
    test('a guest creates an account at checkout, pays, then cancels the booking', async ({
      page,
    }) => {
      const m = messages(lang);
      await mockSettings(page);

      // Tomorrow's showtimes of the first film are all still on sale.
      await page.goto(`/${lang}/films`);
      await page.locator('main a[href*="/films/"]').first().click();
      await page
        .getByRole('group', { name: text(m, 'filters.date') })
        .getByRole('button')
        .nth(1)
        .click();
      await page.locator('main a[href*="/showtimes/"]').last().click();
      const free = page.locator('[data-seat][aria-pressed="false"]:not([aria-disabled])');
      await free.nth(0).click();
      await free.nth(0).click();
      await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(2);
      await page.getByRole('button', { name: text(m, 'seats.continue') }).click();

      // Payment needs an account: the sheet opens on the checkout page.
      const sheet = page.getByRole('dialog', { name: text(m, 'auth.title') });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('tab', { name: text(m, 'auth.register') }).click();
      await sheet.getByLabel(text(m, 'auth.firstName'), { exact: true }).fill('Leila');
      await sheet.getByLabel(text(m, 'auth.lastName'), { exact: true }).fill('Ben Salah');
      await sheet
        .getByLabel(text(m, 'auth.email'), { exact: true })
        .fill(`leila.${lang}@example.com`);
      await sheet.getByLabel(text(m, 'auth.password'), { exact: true }).fill('a-long-password');
      await sheet.getByLabel(text(m, 'auth.terms'), { exact: true }).check();
      await sheet.getByRole('button', { name: text(m, 'auth.submitRegister') }).click();
      await expect(sheet).toBeHidden();

      await page.getByRole('button', { name: text(m, 'card.fill') }).click();
      await page.getByRole('button', { name: pattern(m, 'checkout.pay') }).click();
      const codeField = page.getByLabel(text(m, 'code.label'), { exact: true });
      await expect(codeField).toBeFocused();
      await codeField.fill(await lastCode(page));
      await page.getByRole('button', { name: pattern(m, 'code.confirm') }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: text(m, 'confirmation.title') }),
      ).toBeVisible();
      await expect(page.getByRole('img', { name: pattern(m, 'ticket.qr') })).toBeVisible();

      await page.getByRole('link', { name: text(m, 'confirmation.tickets') }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: text(m, 'nav.tickets') }),
      ).toBeVisible();
      await page
        .getByRole('link', { name: text(m, 'tickets.show') })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: text(m, 'ticket.titleLive') }),
      ).toBeVisible();

      await page.getByRole('button', { name: text(m, 'cancel.confirm') }).click();
      const dialog = page.getByRole('alertdialog', { name: text(m, 'cancel.title') });
      await dialog.getByRole('button', { name: text(m, 'cancel.confirm') }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: text(m, 'ticket.titleCancelled') }),
      ).toBeVisible();
      await expect(page.getByText(text(m, 'ticket.void'))).toBeVisible();

      // Nothing spills past the screen's edge, in either direction of writing.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}
