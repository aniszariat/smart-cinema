import type { PaymentChallenge } from '@smart-cinema/shared';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { formatPrice } from '../../lib/format';
import { useNow } from '../booking/clock';
import { formatCountdown, secondsLeft } from '../booking/countdown';
import { BRAND_NAMES, codeRule, digitsOf, ltr } from './card';

export interface CodeState {
  challenge: PaymentChallenge;
  /** This device's time (ms) from which a new code can be asked for. */
  resendAt: number;
  /** With the mock API: the code it "sent", shown under "Development only". */
  devCode: string | null;
}

/**
 * Payment step 2 (docs/01 P-07, BR-18): the 6-digit code sent by email or SMS. A new code after 30
 * seconds, 3 per card entry; an SMS code can come by email instead; "Change card" goes back.
 */
export function CodeStep({
  state,
  alert,
  onConfirm,
  onResend,
  onChangeCard,
}: {
  state: CodeState;
  alert: ReactNode;
  /** Resolves with the field's error text, or null once the booking is made or another step shows. */
  onConfirm: (code: string) => Promise<string | null>;
  /** Resolves true when a new code went out. */
  onResend: (channel?: 'email') => Promise<boolean>;
  onChangeCard: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const { challenge } = state;
  const wait = secondsLeft(state.resendAt, useNow());

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  /** Shows an error under the field and selects the code, ready to type again. */
  const showError = (message: string) => {
    setError(message);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  };

  const resend = (channel?: 'email') => {
    setSending(true);
    void onResend(channel).then((sent) => {
      setSending(false);
      if (!sent) return;
      setCode('');
      setError(null);
      inputRef.current?.focus();
    });
  };

  return (
    <Card asChild className="mt-4 grid gap-4 p-5 sm:p-6">
      <section aria-labelledby={titleId}>
        <div className="grid gap-1">
          <h2 id={titleId} className="font-body text-h3">
            {t('code.title')}
          </h2>
          <p>
            {t(challenge.channel === 'sms' ? 'code.sentSms' : 'code.sentEmail', {
              to: ltr(challenge.sentTo),
            })}
          </p>
        </div>
        {alert}
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            const rule = codeRule(code);
            if (rule) {
              showError(t(rule));
              return;
            }
            setBusy(true);
            setError(null);
            void onConfirm(code).then((message) => {
              setBusy(false);
              if (message !== null) showError(message);
            });
          }}
        >
          <TextField
            ref={inputRef}
            name="code"
            label={t('code.label')}
            error={error ?? undefined}
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="[&_input]:num [&_input]:text-center [&_input]:text-h3 [&_input]:font-semibold [&_input]:tracking-[0.4em]"
            value={code}
            onChange={(event) => {
              const next = digitsOf(event.target.value).slice(0, 6);
              setCode(next);
              // A shown error goes away as soon as the code is complete.
              if (error !== null && codeRule(next) === null) setError(null);
            }}
            onBlur={(event) => {
              if (event.currentTarget.value) {
                const rule = codeRule(event.currentTarget.value);
                setError(rule && t(rule));
              }
            }}
          />
          <Button type="submit" variant="primary" size="lg" block loading={busy}>
            {busy
              ? t('code.confirming')
              : t('code.confirm', { price: formatPrice(challenge.totalTnd, lang) })}
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {challenge.codesLeft > 0 ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="num"
                disabled={wait > 0 || sending}
                onClick={() => {
                  resend();
                }}
              >
                {wait > 0 ? t('code.resendIn', { time: formatCountdown(wait) }) : t('code.resend')}
              </Button>
              {challenge.channel === 'sms' && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={wait > 0 || sending}
                  onClick={() => {
                    resend('email');
                  }}
                >
                  {t('code.byEmail')}
                </Button>
              )}
            </>
          ) : (
            <p className="text-small text-muted">{t('code.noMore')}</p>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-2 text-small text-muted">
          <Icon name="card" size={20} />
          <span>
            {t('code.card', {
              brand: BRAND_NAMES[challenge.card.brand],
              last4: ltr(challenge.card.last4),
            })}
          </span>
          <Button size="sm" variant="ghost" onClick={onChangeCard}>
            {t('code.change')}
          </Button>
        </p>
        {state.devCode !== null && (
          <p className="text-small text-muted">
            {t('code.dev', { code: ltr(state.devCode) })}{' '}
            <Badge className="ms-1">{t('pay.devTag')}</Badge>
          </p>
        )}
      </section>
    </Card>
  );
}
