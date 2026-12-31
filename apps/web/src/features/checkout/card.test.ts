import { describe, expect, it } from 'vitest';

import { phoneRule } from '../account/phone';
import { cardRules, codeRule, formatExpiry, groupCardNumber, testCardValues } from './card';

describe('card form (P-03)', () => {
  it('groups the number by 4 and writes the expiry as MM/YY while typing', () => {
    expect(groupCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(groupCardNumber('4242-42a')).toBe('4242 42');
    expect(formatExpiry('12')).toBe('12');
    expect(formatExpiry('1229')).toBe('12/29');
    expect(formatExpiry('12/299')).toBe('12/29');
  });

  it('accepts the test cards only; the declined one only in development', () => {
    const production = cardRules(false);
    const development = cardRules(true);
    expect(production.number('')).toBe('card.errNumber');
    expect(production.number('4242 4242 4242 4241')).toBe('card.errNumberBad');
    expect(production.number('4012 8888 8888 1881')).toBe('card.errTest');
    expect(production.number('4242 4242 4242 4242')).toBeNull();
    expect(production.number('5555 5555 5555 4444')).toBeNull();
    expect(production.number('4000 0000 0000 0002')).toBe('card.errTest');
    expect(development.number('4000 0000 0000 0002')).toBeNull();
  });

  it('checks the expiry and the security code', () => {
    const rules = cardRules(false);
    expect(rules.expiry('1229')).toBe('card.errExpiry');
    expect(rules.expiry('13/29')).toBe('card.errExpiry');
    expect(rules.expiry('01/20')).toBe('card.errExpired');
    expect(rules.expiry(testCardValues().expiry)).toBeNull();
    expect(rules.securityCode('12')).toBe('card.errCvc');
    expect(rules.securityCode('123')).toBeNull();
    expect(rules.securityCode('1234')).toBeNull();
  });

  it('fills a test card that passes its own rules', () => {
    const rules = cardRules(false);
    const card = testCardValues();
    expect([
      rules.number(card.number),
      rules.expiry(card.expiry),
      rules.securityCode(card.securityCode),
    ]).toEqual([null, null, null]);
  });
});

describe('codes and mobile number (P-07, A-07)', () => {
  it('wants 6 digits', () => {
    expect(codeRule('12345')).toBe('code.errReq');
    expect(codeRule('123456')).toBeNull();
  });

  it('wants 8 digits, and a number at all only for SMS', () => {
    expect(phoneRule('', 'email')).toBeNull();
    expect(phoneRule('', 'sms')).toBe('account.errPhone');
    expect(phoneRule('9812345', 'email')).toBe('account.errPhone');
    expect(phoneRule('98123456', 'sms')).toBeNull();
  });
});
