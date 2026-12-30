/**
 * Development controls of the mock API (docs/02 §8.3). Settings are read once at startup from
 * localStorage `sc-mock`, so a test can set them before the page loads:
 *
 *   localStorage.setItem('sc-mock', JSON.stringify({ holdSeconds: 20, visitors: false }))
 *
 * In the browser console, `scMock` changes them while the app runs and can make the next seat the
 * visitor picks be taken by someone else a moment earlier. For the customer area it also lists the
 * emails and text messages the mock "sent" (with their links and payment codes; the payment form's
 * "Development only" notice reads the code there), makes the next payment find the prices changed
 * or the sales closed, ends the access token early to try the silent refresh, and restores the demo
 * customers.
 */
import { z } from 'zod';

import type { MockArea } from './areas';
import type { MockEmail } from './server/accounts';
import type { MockServer, MockSettings, PaymentTrouble } from './server/MockServer';

export const MOCK_SETTINGS_KEY = 'sc-mock';

const settingsSchema = z.object({
  /** Seat hold length, 5 seconds to 1 hour (default 480). */
  holdSeconds: z.number().int().min(5).max(3600).optional(),
  /** Simulated other visitors on open seat maps (default true). */
  visitors: z.boolean().optional(),
  /** Whether the assistant is configured (default true). */
  assistant: z.boolean().optional(),
  /** Access token lifetime, 10 seconds to 1 hour (default 900). */
  accessSeconds: z.number().int().min(10).max(3600).optional(),
});

export function readMockSettings(storage: Pick<Storage, 'getItem'>): Partial<MockSettings> {
  try {
    const parsed = settingsSchema.safeParse(JSON.parse(storage.getItem(MOCK_SETTINGS_KEY) ?? '{}'));
    if (parsed.success) return parsed.data;
    console.warn(`[mock API] ignoring localStorage "${MOCK_SETTINGS_KEY}":`, parsed.error.issues);
  } catch {
    console.warn(`[mock API] localStorage "${MOCK_SETTINGS_KEY}" is not JSON; ignoring it`);
  }
  return {};
}

export interface MockControls {
  /** Current settings; changes apply at once (a new hold length applies to new checkouts). */
  readonly settings: MockSettings;
  /** The next seat the visitor asks for is taken a moment earlier by someone else (S-08). */
  loseNextSeat?(): void;
  /** Emails and text messages the mock "sent", oldest first, with their links and codes. */
  readonly outbox?: readonly MockEmail[];
  /** The next payment finds the prices changed (+2 TND a seat) or the sales closed; null clears. */
  nextPayment?(trouble: PaymentTrouble | null): void;
  /** Access tokens stop working now; the next request refreshes the session silently. */
  expireSession?(): void;
  /** Back to the demo customers, as on first use; every session ends. */
  resetCustomers?(): Promise<void>;
}

declare global {
  interface Window {
    scMock?: MockControls;
  }
}

export function createControls(server: MockServer, areas: readonly MockArea[]): MockControls {
  const controls: MockControls = { settings: server.settings };
  if (areas.includes('guest')) {
    controls.loseNextSeat = () => {
      server.armLostRace();
    };
  }
  if (areas.includes('customer')) {
    Object.defineProperty(controls, 'outbox', { get: () => server.outbox(), enumerable: true });
    controls.nextPayment = (trouble) => {
      server.armPaymentTrouble(trouble);
    };
    controls.expireSession = () => {
      server.accounts.expireAccessTokens();
    };
    controls.resetCustomers = () => server.resetCustomers();
  }
  return controls;
}
