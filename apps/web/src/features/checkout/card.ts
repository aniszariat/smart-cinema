/**
 * The payment form's own rules and text helpers (docs/01 P-03, docs/06 checkout). The server checks
 * the same rules again with the contract's schemas; these give the customer the error before the
 * request.
 */
import {
  type CardBrand,
  cardExpired,
  DECLINED_TEST_CARD_NUMBER,
  luhnValid,
  TEST_CARD_NUMBER,
  testCardBrand,
} from '@smart-cinema/shared';

import type { Rule } from '../auth/formRules';

/** Brand names are names, not interface text. */
export const BRAND_NAMES: Record<CardBrand, string> = { visa: 'Visa', mastercard: 'Mastercard' };

export const digitsOf = (value: string) => value.replace(/\D/g, '');

/** "4242 4242 4242 4242" while typing; at most 19 digits. */
export const groupCardNumber = (value: string) =>
  digitsOf(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** "1229" becomes "12/29" while typing. */
export function formatExpiry(value: string): string {
  const digits = digitsOf(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/**
 * Left-to-right inside a sentence in any language, kept on one line: card numbers, masked numbers,
 * codes.
 */
export const ltr = (text: string) => `\u2066${text.replaceAll(' ', '\u00A0')}\u2069`;

export const TEST_CARD_TEXT = groupCardNumber(TEST_CARD_NUMBER);
export const DECLINED_CARD_TEXT = groupCardNumber(DECLINED_TEST_CARD_NUMBER);

/** The test card, with an expiry three years ahead and any security code. */
export function testCardValues(now: Date = new Date()) {
  const year = String((now.getFullYear() + 3) % 100).padStart(2, '0');
  return { number: TEST_CARD_TEXT, expiry: `12/${year}`, securityCode: '123' };
}

const text = (value: string | boolean) => (typeof value === 'string' ? value : '');

/** Translation keys of the card form's errors; the declined card counts only in development. */
export function cardRules(allowDeclined: boolean) {
  return {
    number: (value) => {
      const digits = digitsOf(text(value));
      if (!digits) return 'card.errNumber';
      if (!luhnValid(digits)) return 'card.errNumberBad';
      return testCardBrand(digits, allowDeclined) ? null : 'card.errTest';
    },
    expiry: (value) => {
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(text(value))) return 'card.errExpiry';
      return cardExpired(text(value)) ? 'card.errExpired' : null;
    },
    securityCode: (value) => (/^\d{3,4}$/.test(text(value)) ? null : 'card.errCvc'),
  } satisfies Record<string, Rule>;
}

export const codeRule: Rule = (value) => (/^\d{6}$/.test(text(value)) ? null : 'code.errReq');

/** The code the mock API "sent", for the "Development only" notice (docs/02 §8.3). */
export function devCodeSent(): string | null {
  if (!import.meta.env.DEV) return null;
  const last = window.scMock?.outbox?.at(-1);
  return last?.subject === 'payment-code' ? (last.code ?? null) : null;
}
