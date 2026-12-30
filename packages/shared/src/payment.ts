/**
 * Payment card and confirmation-code rules shared by the web app and the API (docs/01 P-03, P-07,
 * docs/04 §9). Payment is simulated: only the test cards below are accepted, in the browser and on
 * the server, so a real card is never processed. The card number and security code are never
 * stored; only the brand and the last 4 digits are kept.
 */
import { z } from 'zod';

import { TIME_ZONE } from './constants';

export const cardBrandSchema = z.enum(['visa', 'mastercard']);
export type CardBrand = z.infer<typeof cardBrandSchema>;

/** The test card the payment form offers; it always pays. */
export const TEST_CARD_NUMBER = '4242424242424242';
/** Always declined; accepted only while PAYMENT_SIMULATE_FAILURES is on (docs/02 §7). */
export const DECLINED_TEST_CARD_NUMBER = '4000000000000002';

const PAYING_TEST_CARDS: Readonly<Record<string, CardBrand>> = {
  [TEST_CARD_NUMBER]: 'visa',
  '5555555555554444': 'mastercard',
};

/** The brand of a test card, or null when the number isn't one (the declined card only when allowed). */
export function testCardBrand(number: string, allowDeclined: boolean): CardBrand | null {
  if (number === DECLINED_TEST_CARD_NUMBER) return allowDeclined ? 'visa' : null;
  return PAYING_TEST_CARDS[number] ?? null;
}

/** The brand shown while typing: Visa starts with 4, Mastercard with 51–55 or 22–27. */
export function cardBrandOf(number: string): CardBrand | null {
  if (number.startsWith('4')) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(number)) return 'mastercard';
  return null;
}

/** The card number's check digit (Luhn), for 12 to 19 digits. */
export function luhnValid(number: string): boolean {
  if (!/^\d{12,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let digit = Number(number[number.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

const EXPIRY = /^(0[1-9]|1[0-2])\/(\d{2})$/;

/** `MM/YY` is past when its month has ended in Tunisia; a card works until the end of its month. */
export function cardExpired(expiry: string, now: Date = new Date()): boolean {
  const match = EXPIRY.exec(expiry);
  if (!match) return true;
  const [year, month] = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);
  const cardYear = 2000 + Number(match[2]);
  const cardMonth = Number(match[1]);
  return cardYear < (year ?? 0) || (cardYear === year && cardMonth < (month ?? 0));
}

export const cardNumberSchema = z
  .string()
  .regex(/^\d{12,19}$/, 'Digits only')
  .refine(luhnValid, { error: 'The check digit is wrong' });

export const cardExpirySchema = z
  .string()
  .regex(EXPIRY, 'Use MM/YY')
  .refine((expiry) => !cardExpired(expiry), { error: 'This card has expired' });

export const securityCodeSchema = z.string().regex(/^\d{3,4}$/, '3 or 4 digits');

/** Sent only in payment step 1; never stored or logged (the logger redacts `card.*`). */
export const paymentCardSchema = z.object({
  number: cardNumberSchema,
  expiry: cardExpirySchema,
  securityCode: securityCodeSchema,
});
export type PaymentCard = z.infer<typeof paymentCardSchema>;

export const paymentCodeSchema = z.string().regex(/^\d{6}$/, 'Six digits');

/** A Tunisian mobile number in E.164: `+216` and 8 digits (docs/03 `users.phone`). */
export const tunisianMobileSchema = z.string().regex(/^\+216\d{8}$/, 'Use +216 and 8 digits');

/** `+216 98 123 456`, as the account shows it. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/^\+216/, '');
  return `+216 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}

/** Where a code went, without giving the address away: `y•••••@example.com`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const user = email.slice(0, at);
  return `${user.slice(0, 1)}${'•'.repeat(Math.max(3, user.length - 1))}${email.slice(at)}`;
}

/** `+216 •• ••• 456`. */
export function maskPhone(phone: string): string {
  return `+216 •• ••• ${phone.slice(-3)}`;
}
