import { expect, test } from '@playwright/test';

// Smoke test: the app starts, picks a language and shows the catalogue from the mock API.

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('/ opens the French home page with the films from the mock API', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/fr$/);
    await expect(page.getByRole('heading', { name: 'À l’affiche' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    expect(errors).toEqual([]);
  });
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('/ follows the browser language', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/de$/);
    await expect(page.getByRole('heading', { name: 'Jetzt im Kino' })).toBeVisible();
  });
});

test('Arabic pages are right to left', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'يُعرض الآن' })).toBeVisible();
});

test.describe('in English', () => {
  test.use({ locale: 'en-GB' });

  test('a path without a language gets one, and unknown pages say so', async ({ page }) => {
    await page.goto('/films');
    await expect(page).toHaveURL(/\/en\/films$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Films' })).toBeVisible();
    await page.goto('/en/nowhere');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
