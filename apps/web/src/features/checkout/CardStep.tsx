import { cardBrandOf, type Checkout, type Me } from '@smart-cinema/shared';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Field, inputClass, TextField } from '../../components/Field';
import { formatPrice } from '../../lib/format';
import { useForm } from '../auth/useForm';
import {
  BRAND_NAMES,
  cardRules,
  DECLINED_CARD_TEXT,
  digitsOf,
  formatExpiry,
  groupCardNumber,
  ltr,
  TEST_CARD_TEXT,
  testCardValues,
} from './card';

export interface CardValues {
  /** As typed, grouped by 4. */
  number: string;
  expiry: string;
  securityCode: string;
}

/**
 * Payment step 1 (docs/01 P-03): the card form. Only the test cards work, so the note gives the
 * test card and fills it in; the card fields stay left to right in every language.
 */
export function CardStep({
  checkout,
  user,
  initial,
  busy,
  focusNumber,
  alert,
  onSubmit,
}: {
  checkout: Checkout;
  user: Me;
  initial: CardValues;
  busy: boolean;
  /** Back from the code step: the number gets focus. */
  focusNumber: boolean;
  alert: ReactNode;
  onSubmit: (values: CardValues) => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const titleId = useId();
  const numberRef = useRef<HTMLInputElement>(null);
  const payRef = useRef<HTMLButtonElement>(null);
  const form = useForm(cardRules(checkout.canSimulateDecline), { ...initial });
  useEffect(() => {
    if (focusNumber) numberRef.current?.focus();
  }, [focusNumber]);

  const value = (key: keyof CardValues) => String(form.values[key]);
  const error = (key: keyof CardValues) => {
    const found = form.field(key).error;
    return found === undefined ? undefined : t(found, { card: ltr(TEST_CARD_TEXT) });
  };
  const brand = cardBrandOf(digitsOf(value('number')));

  return (
    <Card asChild className="mt-4 grid gap-4 p-5 sm:p-6">
      <section aria-labelledby={titleId}>
        <div className="grid gap-1">
          <h2 id={titleId} className="font-body text-h3">
            {t('checkout.payTitle')}
          </h2>
          <p className="text-small text-muted">{t('checkout.signedAs', { email: user.email })}</p>
        </div>
        <Alert tone="info" title={t('card.sim')}>
          <p>{t('card.test', { card: ltr(TEST_CARD_TEXT) })}</p>
          <Button
            size="sm"
            className="mt-3"
            onClick={() => {
              const filled = testCardValues();
              form.set('number', filled.number);
              form.set('expiry', filled.expiry);
              form.set('securityCode', filled.securityCode);
              payRef.current?.focus();
            }}
          >
            {t('card.fill')}
          </Button>
        </Alert>
        {alert}
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            const values = form.submit(event);
            if (values && !busy) {
              onSubmit({
                number: String(values.number),
                expiry: String(values.expiry),
                securityCode: String(values.securityCode),
              });
            }
          }}
        >
          <Field label={t('card.number')} error={error('number')}>
            {(ids) => (
              <div dir="ltr" className="relative">
                <input
                  {...ids}
                  ref={numberRef}
                  name="number"
                  onBlur={form.field('number').onBlur}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  maxLength={23}
                  className={`${inputClass} num pe-28`}
                  value={value('number')}
                  onChange={(event) => {
                    form.set('number', groupCardNumber(event.target.value));
                  }}
                />
                {brand && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 end-3.5 flex items-center text-small font-semibold text-muted"
                  >
                    {BRAND_NAMES[brand]}
                  </span>
                )}
              </div>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <TextField
              {...form.field('expiry')}
              error={error('expiry')}
              label={t('card.expiry')}
              hint={t('card.expiryHint')}
              dir="ltr"
              inputMode="numeric"
              autoComplete="cc-exp"
              maxLength={5}
              className="num"
              value={value('expiry')}
              onChange={(event) => {
                form.set('expiry', formatExpiry(event.target.value));
              }}
            />
            <TextField
              {...form.field('securityCode')}
              error={error('securityCode')}
              label={t('card.cvc')}
              hint={t('card.cvcHint')}
              dir="ltr"
              inputMode="numeric"
              autoComplete="cc-csc"
              maxLength={4}
              className="num"
              value={value('securityCode')}
              onChange={(event) => {
                form.set('securityCode', digitsOf(event.target.value).slice(0, 4));
              }}
            />
          </div>
          <Button ref={payRef} type="submit" variant="primary" size="lg" block loading={busy}>
            {busy
              ? t('card.checking')
              : t('checkout.pay', { price: formatPrice(checkout.totalTnd, lang) })}
          </Button>
        </form>
        {checkout.canSimulateDecline && (
          <p className="text-small text-muted">
            {t('card.dev', { card: ltr(DECLINED_CARD_TEXT) })}{' '}
            <Badge className="ms-1">{t('pay.devTag')}</Badge>
          </p>
        )}
      </section>
    </Card>
  );
}
