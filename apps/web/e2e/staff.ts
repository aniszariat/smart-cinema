import { expect, type Page } from '@playwright/test';

import { messages, text, type Lang } from './messages';

/** The demo staff of the README (mock API only; the password is public on purpose). */
export const STAFF = {
  sami: 'sami.haddad@smartcinema.example',
  ines: 'ines.gharbi@smartcinema.example',
  walid: 'walid.mejri@smartcinema.example',
} as const;
const PASSWORD = 'popcorn-night';

/**
 * Signs in on the staff sign-in form that the back office and the scanner show in place, and
 * waits for the welcome message.
 */
export async function signInAs(page: Page, who: keyof typeof STAFF, lang: Lang = 'en') {
  const m = messages(lang);
  await page.getByLabel(text(m, 'auth.email'), { exact: true }).fill(STAFF[who]);
  await page.getByLabel(text(m, 'auth.password'), { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: text(m, 'header.signIn'), exact: true }).click();
  await expect(
    page.getByText(text(m, 'auth.signedIn', { email: STAFF[who] }), { exact: true }),
  ).toBeVisible();
}

export type SampleKind =
  'valid' | 'already_used' | 'cancelled' | 'wrong_cinema' | 'too_early' | 'too_late' | 'unknown';

/** The mock's dev control (README, "Mock API"): a ticket that gives `kind` at the door. */
export async function sampleTicket(
  page: Page,
  kind: SampleKind,
  cinema?: string,
): Promise<{ code: string; reference: string }> {
  const ticket = await page.evaluate(
    ([wanted, slug]) => {
      type Ticket = { code: string; reference: string } | null;
      const controls = (window as { scMock?: { sampleTicket?(k: string, c?: string): Ticket } })
        .scMock;
      return controls?.sampleTicket?.(wanted, slug) ?? null;
    },
    [kind, cinema] as const,
  );
  if (!ticket) throw new Error(`No sample ticket for ${kind}`);
  return ticket;
}

/** A day in Tunis as `YYYY-MM-DD`, `offset` days from today. */
export function tunisDay(offset = 0): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}
