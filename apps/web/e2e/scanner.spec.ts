import { expect, test, type Page } from '@playwright/test';
import QRCode from 'qrcode';

import { escapeRegExp, LANGS, messages, text } from './messages';
import { sampleTicket, signInAs, tunisDay, type SampleKind } from './staff';

/**
 * The door-staff scanner against the mock API (docs/07 F3), once in each language: every scan
 * result, read from a QR code by the app's own decoder. The camera is a canvas the test draws
 * each ticket's QR code on, handed to the page in place of the device, so the whole path runs:
 * the video, the QR reader, the scan request and the result screen.
 *
 * The page's clock starts today at 19:00 in Tunis, when a show opens for check-in at Pathé Azur
 * City (Walid's cinema), so every kind of ticket exists whatever the time of the run.
 */

const KINDS = [
  'valid',
  'already_used',
  'cancelled',
  'wrong_cinema',
  'too_early',
  'too_late',
  'unknown',
] as const satisfies readonly SampleKind[];

/** The result screen's vibration for each kind (doc 06: one short, two, two long). */
const VALID = [120];
const USED = [150, 90, 150];
const REFUSED = [350, 120, 350];

interface FakeCamera {
  show(picture: string | null): Promise<void>;
}

interface TestWindow {
  fakeCamera: FakeCamera;
  vibrations: number[][];
}

/**
 * Replaces the camera with a canvas that shows a QR code when the test asks, and records the
 * vibrations the page asks for.
 */
async function fakeDevices(page: Page) {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext('2d');
    let picture: HTMLImageElement | null = null;
    const draw = () => {
      if (!context) return;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (picture) context.drawImage(picture, 160, 80, 320, 320);
    };
    draw();
    // A canvas stream only sends a frame when the canvas is drawn on.
    setInterval(draw, 100);

    const testWindow = window as unknown as TestWindow;
    testWindow.vibrations = [];
    testWindow.fakeCamera = {
      show: (url) =>
        new Promise((resolve) => {
          if (!url) {
            picture = null;
            draw();
            resolve();
            return;
          }
          const image = new Image();
          image.onload = () => {
            picture = image;
            draw();
            resolve();
          };
          image.src = url;
        }),
    };
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(canvas.captureStream(15));
    // A new pattern replaces the one playing, so the same pattern asked again at once is still one
    // buzz: in development, React's StrictMode runs the result screen's effect twice.
    let last = { pattern: '', at: 0 };
    navigator.vibrate = (pattern) => {
      const steps = typeof pattern === 'number' ? [pattern] : Array.from(pattern);
      const key = steps.join();
      const now = Date.now();
      if (last.pattern !== key || now - last.at > 100) testWindow.vibrations.push(steps);
      last = { pattern: key, at: now };
      return true;
    };
  });
}

async function show(page: Page, code: string | null) {
  const picture = code ? await QRCode.toDataURL(code, { margin: 2, width: 320 }) : null;
  await page.evaluate(async (url) => {
    await (window as unknown as TestWindow).fakeCamera.show(url);
  }, picture);
}

for (const lang of LANGS) {
  test(`the scanner shows every scan result in ${lang}`, async ({ page }) => {
    const s = messages(lang, 'scanner');
    await page.clock.install({ time: Date.parse(`${tunisDay()}T19:00:00+01:00`) });
    await fakeDevices(page);

    await page.goto(`/${lang}/staff/scan`);
    await expect(page.getByText(text(s, 'gate.signIn'))).toBeVisible();
    await signInAs(page, 'walid', lang);
    await expect(page.getByText(text(s, 'camera.aim'), { exact: true })).toBeVisible();

    const tickets = new Map<SampleKind, string>();
    for (const kind of KINDS) tickets.set(kind, (await sampleTicket(page, kind)).code);
    const next = page.getByRole('button', { name: text(s, 'result.next') });

    for (const kind of KINDS) {
      await show(page, tickets.get(kind) ?? null);
      await expect(
        page.getByRole('heading', { level: 1, name: text(s, `result.${kind}.title`), exact: true }),
      ).toBeVisible();
      await show(page, null);
      await next.click();
      await expect(page.getByText(text(s, 'camera.aim'), { exact: true })).toBeVisible();
      if (kind !== 'valid') {
        // The camera screen keeps the answer: "Last scan: cancelled · The Matrix · …".
        await expect(
          page.getByRole('button', {
            name: new RegExp(`^${escapeRegExp(text(s, `last.${kind}`))}`),
          }),
        ).toBeVisible();
      }
    }

    // The valid ticket again: used now, and by Walid.
    await show(page, tickets.get('valid') ?? null);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: text(s, 'result.already_used.title'),
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Walid Mejri');

    const vibrations = await page.evaluate(() => (window as unknown as TestWindow).vibrations);
    expect(vibrations).toEqual([VALID, USED, REFUSED, REFUSED, REFUSED, REFUSED, REFUSED, USED]);
  });
}
