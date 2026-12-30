import { defineConfig, devices } from '@playwright/test';

// Settings come from the root .env when it exists (docs/02 §4.4).
try {
  process.loadEnvFile('../../.env');
} catch {
  // No .env: defaults apply.
}

/**
 * Playwright's own Chromium by default (`npx playwright install chromium`). Set PLAYWRIGHT_CHANNEL to
 * `msedge` or `chrome` to use a browser already installed on the machine instead.
 */
const channelSetting = process.env.PLAYWRIGHT_CHANNEL?.trim();
const channel = channelSetting === '' ? undefined : channelSetting; // empty in .env = not set
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  reporter: isCi ? 'github' : 'list',
  // Each test opens a fresh browser profile against the dev server, which builds the mock's demo
  // data on first use; with every worker loading pages at once, 5 s for an element can run short.
  expect: { timeout: 10_000 },
  // A test is a journey of several pages, each starting the app and its mock: 30 s can run short
  // when every worker does that at once.
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel } }],
  // Frontend phases run against the mock API in the browser.
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !isCi,
    env: { VITE_MOCK_AREAS: process.env.VITE_MOCK_AREAS ?? 'guest,customer,admin' },
  },
});
