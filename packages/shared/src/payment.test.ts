import { describe, expect, it } from 'vitest';

import {
  cardBrandOf,
  cardExpired,
  DECLINED_TEST_CARD_NUMBER,
  formatPhone,
  luhnValid,
  maskEmail,
  maskPhone,
  TEST_CARD_NUMBER,
  testCardBrand,
} from './payment';

describe('test cards (P-03)', () => {
  it('knows the paying test cards and their brands', () => {
    expect(testCardBrand(TEST_CARD_NUMBER, false)).toBe('visa');
    expect(testCardBrand('5555555555554444', false)).toBe('mastercard');
  });

  it('accepts the declined card only while failures are simulated', () => {
    expect(testCardBrand(DECLINED_TEST_CARD_NUMBER, true)).toBe('visa');
    expect(testCardBrand(DECLINED_TEST_CARD_NUMBER, false)).toBeNull();
  });

  it('refuses any other card, even a valid one', () => {
    expect(luhnValid('4012888888881881')).toBe(true);
    expect(testCardBrand('4012888888881881', true)).toBeNull();
  });
});

describe('card checks', () => {
  it('checks the Luhn digit', () => {
    expect(luhnValid(TEST_CARD_NUMBER)).toBe(true);
    expect(luhnValid('5555555555554444')).toBe(true);
    expect(luhnValid('4242424242424241')).toBe(false);
    expect(luhnValid('42424242')).toBe(false);
    expect(luhnValid('4242-4242-4242-4242')).toBe(false);
  });

  it('shows the brand while typing', () => {
    expect(cardBrandOf('4')).toBe('visa');
    expect(cardBrandOf('5555')).toBe('mastercard');
    expect(cardBrandOf('2221')).toBe('mastercard');
    expect(cardBrandOf('3782')).toBeNull();
  });

  it('lets a card work until the end of its month, in Tunisia', () => {
    // 31 March 2027, 23:30 UTC is already 1 April in Tunis (UTC+1).
    const now = new Date('2027-03-31T23:30:00Z');
    expect(cardExpired('03/27', now)).toBe(true);
    expect(cardExpired('04/27', now)).toBe(false);
    expect(cardExpired('12/26', now)).toBe(true);
    expect(cardExpired('01/28', now)).toBe(false);
    expect(cardExpired('3/27', now)).toBe(true);
  });
});

describe('where a code went (P-07)', () => {
  it('masks the email and the mobile number', () => {
    expect(maskEmail('yasmine.trabelsi@example.com')).toBe('y•••••••••••••••@example.com');
    expect(maskEmail('al@example.com')).toBe('a•••@example.com');
    expect(maskPhone('+21698123456')).toBe('+216 •• ••• 456');
  });

  it('writes the mobile number in groups', () => {
    expect(formatPhone('+21698123456')).toBe('+216 98 123 456');
  });
});
