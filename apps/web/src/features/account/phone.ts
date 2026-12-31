import type { CodeChannel } from '@smart-cinema/shared';

/**
 * The mobile number of the payment-codes form (docs/01 A-07): the 8 digits after +216, optional
 * unless codes go by SMS. Answers the translation key of the error, or null.
 */
export function phoneRule(digits: string, channel: CodeChannel): string | null {
  if (!digits) return channel === 'sms' ? 'account.errPhone' : null;
  return /^\d{8}$/.test(digits) ? null : 'account.errPhone';
}

/** `+21698123456` → `98123456` for the field, and back for the request. */
export const phoneDigits = (phone: string | null) => (phone ?? '').replace(/^\+216/, '');
export const phoneValue = (digits: string) => (digits ? `+216${digits}` : null);
