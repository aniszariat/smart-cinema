/**
 * After sign-in, the guest's hold moves to the account (docs/04 §8), keeping its timer. One claim per
 * account and checkout, shared by the hold watcher and the pay button; claiming one's own checkout
 * again changes nothing.
 */
import { claimCheckout, type Checkout, type Locale } from '@smart-cinema/shared';

import { apiRequest } from '../../lib/api';

const claims = new Map<string, Promise<Checkout>>();

export function claimHold(userId: string, checkoutId: string, language: Locale): Promise<Checkout> {
  const key = `${userId}:${checkoutId}`;
  let claim = claims.get(key);
  if (!claim) {
    claim = apiRequest(claimCheckout, { params: { id: checkoutId }, language });
    claims.set(key, claim);
    // A failed claim may be tried again.
    claim.catch(() => claims.delete(key));
  }
  return claim;
}
