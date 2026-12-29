import {
  getMe,
  IDEMPOTENCY_HEADER,
  payCheckout,
  priceChangedDetailsSchema,
  releaseCheckout,
  type Checkout,
  type Me,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { formatPrice } from '../../lib/format';
import { useAuth } from '../auth/authContext';
import { ResendButton } from '../auth/ResendButton';
import { claimHold } from '../booking/claim';
import { useHoldEvents } from '../booking/hold';
import { checkoutKey, seatMapQuery, storeCheckout } from '../booking/queries';
import { bookingQuery, bookingsKey } from '../tickets/queries';

/** What the last payment attempt ran into, shown above the pay button. */
type Problem =
  | { kind: 'declined' }
  | { kind: 'price'; before: number; now: number }
  | { kind: 'verify' }
  | { kind: 'failed' };

/**
 * Simulated payment (docs/04 §9, docs/01 P-03): each attempt has its own idempotency key, so a
 * repeated request can't book twice, and the button is busy while it runs. A declined payment, a
 * price change or an unconfirmed email keep the seats held and say what to do; an ended hold or
 * closed sales release them.
 */
export function PayCard({
  checkout,
  user,
  onPriceChanged,
  onSalesClosed,
}: {
  checkout: Checkout;
  user: Me;
  onPriceChanged: (previousTotal: number) => void;
  onSalesClosed: (filmSlug: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { expire } = useHoldEvents();
  const titleId = useId();
  const [decline, setDecline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem) alertRef.current?.focus();
  }, [problem]);

  const fail = async (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setProblem({ kind: 'failed' });
      return;
    }
    switch (error.code) {
      case 'PAYMENT_DECLINED':
        setProblem({ kind: 'declined' });
        return;
      case 'PRICE_CHANGED': {
        const details = priceChangedDetailsSchema.safeParse(error.details);
        onPriceChanged(checkout.totalTnd);
        // The summary shows the new prices; the button then pays the new total.
        await queryClient.refetchQueries({ queryKey: checkoutKey(lang) });
        setProblem({
          kind: 'price',
          before: checkout.totalTnd,
          now: details.success ? details.data.totalTnd : checkout.totalTnd,
        });
        return;
      }
      case 'EMAIL_NOT_VERIFIED':
        setProblem({ kind: 'verify' });
        return;
      case 'HOLD_EXPIRED':
        expire(checkout.id, 'payment');
        return;
      case 'SALES_CLOSED':
        // Nothing can be booked any more: free the seats and say so.
        void apiRequest(releaseCheckout, { params: { id: checkout.id }, language: lang }).catch(
          () => undefined,
        );
        void queryClient.invalidateQueries({
          queryKey: seatMapQuery(checkout.showtime.id).queryKey,
        });
        onSalesClosed(checkout.showtime.film.slug);
        storeCheckout(queryClient, lang, null);
        return;
      default:
        setProblem({ kind: 'failed' });
    }
  };

  const pay = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await claimHold(user.id, checkout.id, lang);
      const booking = await apiRequest(payCheckout, {
        params: { id: checkout.id },
        body: {
          expectedTotalTnd: checkout.totalTnd,
          simulateDecline: checkout.canSimulateDecline && decline,
        },
        headers: { [IDEMPOTENCY_HEADER]: crypto.randomUUID() },
        language: lang,
      });
      queryClient.setQueryData(bookingQuery(lang, booking.id).queryKey, booking);
      void queryClient.invalidateQueries({ queryKey: bookingsKey() });
      void queryClient.invalidateQueries({ queryKey: seatMapQuery(checkout.showtime.id).queryKey });
      await navigate(`/${lang}/bookings/${booking.id}/confirmed`, { replace: true });
      storeCheckout(queryClient, lang, null);
    } catch (error) {
      setBusy(false);
      await fail(error);
    }
  };

  return (
    <Card asChild className="mt-4 grid gap-3 p-5 sm:p-6">
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className="font-body text-h3">
          {t('checkout.payTitle')}
        </h2>
        <p className="text-small text-muted">{t('checkout.signedAs', { email: user.email })}</p>
        <p className="inline-flex items-center gap-2 font-medium text-success">
          <Icon name="check" />
          {t('checkout.sim')}
        </p>
        {problem && (
          <div ref={alertRef} tabIndex={-1} className="outline-none">
            <PaymentProblem
              problem={problem}
              onVerified={() => {
                setProblem(null);
              }}
            />
          </div>
        )}
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          onClick={() => {
            void pay();
          }}
        >
          {busy
            ? t('pay.paying')
            : t('checkout.pay', { price: formatPrice(checkout.totalTnd, lang) })}
        </Button>
        {checkout.canSimulateDecline && (
          <Checkbox
            className="text-small text-muted"
            checked={decline}
            onChange={(event) => {
              setDecline(event.target.checked);
            }}
            label={
              <>
                {t('pay.dev')} <Badge className="ms-1">{t('pay.devTag')}</Badge>
              </>
            }
          />
        )}
      </section>
    </Card>
  );
}

function PaymentProblem({ problem, onVerified }: { problem: Problem; onVerified: () => void }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const alert = (
    tone: 'danger' | 'warning',
    title: string,
    body: ReactNode,
    action?: ReactNode,
  ) => (
    <Alert tone={tone} role="alert" title={title} action={action}>
      {body}
    </Alert>
  );
  switch (problem.kind) {
    case 'declined':
      return alert('danger', t('pay.declinedTitle'), t('pay.declined'));
    case 'price':
      return alert(
        'warning',
        t('pay.priceTitle'),
        t('pay.price', {
          new: formatPrice(problem.now, lang),
          old: formatPrice(problem.before, lang),
        }),
      );
    case 'verify':
      return <VerifyProblem onVerified={onVerified} />;
    case 'failed':
      return alert('danger', t('auth.error.generic'), null);
  }
}

/** Not the first booking and the email isn't confirmed (BR-11): resend the link, or check again. */
function VerifyProblem({ onVerified }: { onVerified: () => void }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  return (
    <Alert tone="warning" role="alert" title={t('pay.verifyTitle')}>
      <p>{t('pay.verify', { email: auth.user?.email ?? '' })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ResendButton size="sm" label={t('pay.resend')} />
        <Button
          size="sm"
          variant="ghost"
          loading={checking}
          onClick={() => {
            setChecking(true);
            apiRequest(getMe, { language: lang })
              .then(
                (me) => {
                  auth.setUser(me);
                  if (me.emailVerified) {
                    toast(t('pay.verifiedToast'), { tone: 'success' });
                    onVerified();
                  } else {
                    toast(t('pay.notVerified'), { tone: 'warning' });
                  }
                },
                () => {
                  toast(t('auth.error.generic'), { tone: 'danger' });
                },
              )
              .finally(() => {
                setChecking(false);
              });
          }}
        >
          {t('pay.checked')}
        </Button>
      </div>
    </Alert>
  );
}
