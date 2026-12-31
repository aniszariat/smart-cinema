import { expect, test, type Page } from '@playwright/test';

/**
 * The guest journey against the mock API (docs/07 F1): browse in French and in Arabic, hold seats,
 * let a hold run out, and lose a seat to someone faster. Simulated visitors are off so seats only
 * change when a test changes them.
 */

async function mockSettings(page: Page, settings: { holdSeconds?: number }) {
  await page.addInitScript(
    (value) => {
      localStorage.setItem('sc-mock', JSON.stringify(value));
    },
    { visitors: false, ...settings },
  );
}

/** From the film list, the first film's showtimes tomorrow (all still on sale), then a seat map. */
async function openSeatMap(page: Page, lang: string, dateLabel: string) {
  await page.goto(`/${lang}/films`);
  await page.locator('main a[href*="/films/"]').first().click();
  await page.getByRole('group', { name: dateLabel }).getByRole('button').nth(1).click();
  await page.locator('main a[href*="/showtimes/"]').last().click();
  await expect(page).toHaveURL(/\/showtimes\/[^/]+\/seats$/);
  await expect(page.locator('[data-seat]').first()).toBeVisible();
}

function freeSeats(page: Page) {
  return page.locator('[data-seat][aria-pressed="false"]:not([aria-disabled])');
}

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('a guest browses, holds two seats and reaches the checkout', async ({ page }) => {
    await mockSettings(page, {});
    await openSeatMap(page, 'fr', 'Date');
    await expect(page.getByTestId('hold-timer')).toHaveText('8:00');

    await freeSeats(page).nth(0).click();
    await freeSeats(page).nth(0).click();
    await expect(page.getByText(/^2 places · 2 personnes$/)).toBeVisible();
    await expect(page.getByTestId('hold-timer')).toHaveText(/^7:[45]\d$/);

    // On other pages the header keeps the hold in view.
    await page.locator('header').getByRole('link', { name: 'Films', exact: true }).click();
    const chip = page.getByRole('link', { name: /^Revenir à vos places, il reste [78]:\d\d$/ });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(2);

    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page).toHaveURL(/\/fr\/checkout\/[^/]+$/);
    const sheet = page.getByRole('dialog', { name: 'Connectez-vous pour continuer' });
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByText(/^Vos places sont réservées\. Il reste [78]:\d\d\.$/),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Finaliser la réservation' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Connectez-vous pour payer' })).toBeVisible();
  });
});

test.describe('in Arabic on a 360 px phone', () => {
  test.use({ locale: 'ar-TN', viewport: { width: 360, height: 780 } });

  test('pages read right to left, the seat map stays left to right, nothing overflows', async ({
    page,
  }) => {
    await mockSettings(page, {});
    await page.goto('/');
    await expect(page).toHaveURL(/\/ar$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'يُعرض الآن' })).toBeVisible();

    await openSeatMap(page, 'ar', 'التاريخ');
    const map = page.getByRole('group', { name: 'مخطط القاعة' });
    await expect(map).toHaveAttribute('dir', 'ltr');
    await expect(map.getByRole('button', { name: /^الصف A، المقعد 1،/ })).toHaveCount(1);
    await freeSeats(page).nth(0).click();
    await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('in English', () => {
  test.use({ locale: 'en-GB' });

  test('a hold that runs out is released and the guest is told', async ({ page }) => {
    await mockSettings(page, { holdSeconds: 8 });
    await openSeatMap(page, 'en', 'Date');
    await freeSeats(page).nth(0).click();
    await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(1);

    const dialog = page.getByRole('alertdialog', { name: 'Time’s up' });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Choose seats again' }).click();
    await expect(page.getByTestId('hold-timer')).toHaveText('8:00');
  });

  test('a minute before the end, the guest is warned', async ({ page }) => {
    await mockSettings(page, { holdSeconds: 63 });
    await openSeatMap(page, 'en', 'Date');
    await freeSeats(page).nth(0).click();
    await expect(page.getByText('1 minute left.', { exact: true })).toBeVisible({
      timeout: 10_000,
    });
  });

  test('a seat someone takes a moment earlier is shown as taken', async ({ page }) => {
    await mockSettings(page, {});
    await openSeatMap(page, 'en', 'Date');
    // The mock's console controls (src/mocks/controls.ts).
    await page.evaluate(() => {
      (window as Window & { scMock?: { loseNextSeat: () => void } }).scMock?.loseNextSeat();
    });
    const seat = freeSeats(page).nth(0);
    const id = await seat.getAttribute('data-seat');
    await seat.click();
    await expect(page.getByText(/^Someone just took .+\. Pick another seat\.$/)).toBeVisible();
    await expect(page.locator(`[data-seat="${id ?? ''}"]`)).toHaveAttribute(
      'aria-label',
      /, held by someone else$/,
    );
    await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(0);
  });
});

test.describe('on a 360 px phone', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  const languages = [
    { lang: 'fr', theme: 'dark', next: 'Continuer' },
    { lang: 'ar', theme: 'light', next: 'متابعة' },
    { lang: 'en', theme: 'light', next: 'Continue' },
    { lang: 'de', theme: 'dark', next: 'Weiter' },
  ] as const;

  for (const { lang, theme, next } of languages) {
    test(`the guest journey fits the screen in ${lang} (${theme})`, async ({ page }) => {
      await mockSettings(page, {});
      await page.addInitScript((value) => {
        localStorage.setItem('sc-theme', value);
      }, theme);
      const expectNoOverflow = async (where: string) => {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, where).toBeLessThanOrEqual(0);
      };
      const visit = async (path: string) => {
        await page.goto(path);
        await expect(page.locator('main h1')).toBeVisible();
        await expectNoOverflow(path);
      };

      await visit(`/${lang}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await visit(`/${lang}/films`);
      await visit(
        (await page.locator('main a[href*="/films/"]').first().getAttribute('href')) ?? '',
      );
      await visit(`/${lang}/cinemas`);
      await visit(
        (await page.locator('main a[href*="/cinemas/"]').first().getAttribute('href')) ?? '',
      );

      // The cinema page opens on the first day with shows on sale; the last one starts latest.
      await page.locator('main a[href*="/showtimes/"]').last().click();
      await expect(page.locator('[data-seat]').first()).toBeVisible();
      await freeSeats(page).nth(0).click();
      await expect(page.locator('[data-seat][aria-pressed="true"]')).toHaveCount(1);
      await expectNoOverflow('seat map');

      await page.getByRole('button', { name: next }).click();
      await expect(page).toHaveURL(/\/checkout\/[^/]+$/);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('main h1')).toBeVisible();
      await expectNoOverflow('checkout');
    });
  }
});
