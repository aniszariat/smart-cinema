import { expect, test } from '@playwright/test';

// Phase 0 smoke test: the app starts, picks a language and answers a request from the mock API.

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('/ opens the French home page, which answers from the mock API', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/fr$/);
    await expect(page.getByTestId('api-status')).toContainText('Connectée');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    expect(errors).toEqual([]);
  });
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('/ follows the browser language', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/de$/);
    await expect(page.getByTestId('api-status')).toContainText('Verbunden');
  });
});

test('Arabic pages are right to left', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('api-status')).toContainText('متصلة');
});

test.describe('in English', () => {
  test.use({ locale: 'en-GB' });

  test('a path without a language gets one, and unknown pages say so', async ({ page }) => {
    await page.goto('/films');
    await expect(page).toHaveURL(/\/en\/films$/);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
