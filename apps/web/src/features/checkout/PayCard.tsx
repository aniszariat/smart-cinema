import {
  confirmPayment,
  getMe,
  IDEMPOTENCY_HEADER,
  paymentCodeTooSoonDetailsSchema,
  paymentCodeWrongDetailsSchema,
  type PaymentChallengeAnswer,
  priceChangedDetailsSchema,
  releaseCheckout,
  resendPaymentCode,
  startPayment,
  type Checkout,
  type Me,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { formatNumber, formatPrice } from '../../lib/format';
import { useAuth } from '../auth/authContext';
import { ResendButton } from '../auth/ResendButton';
import { claimHold } from '../booking/claim';
import { useHoldEvents } from '../booking/hold';
import { checkoutKey, seatMapQuery, storeCheckout } from '../booking/queries';
import { bookingQuery, bookingsKey } from '../tickets/queries';
import { digitsOf, devCodeSent, ltr, TEST_CARD_TEXT } from './card';
import { CardStep, type CardValues } from './CardStep';
import { CodeStep, type CodeState } from './CodeStep';

/** What the last payment attempt ran into, shown above the form. */
type Problem =
  | { kind: 'declined' }
  | { kind: 'price'; before: number; now: number }
  | { kind: 'verify' }
  | { kind: 'locked' }
  | { kind: 'testCard' }
  | { kind: 'failed' };

const NO_CARD: CardValues = { number: '', expiry: '', securityCode: '' };

/**
 * Simulated card payment in two steps (docs/04 §9, docs/01 P-03, P-07): the card, then the code sent
 * by email or SMS. Each confirmation has its own idempotency key, so a repeated request can't book
 * twice, and the buttons are busy while a request runs. A declined card, a price change, an
 * unconfirmed email or too many wrong codes keep the seats held and say what to do; an ended hold or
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
  const toast = useToast();
  const { expire } = useHoldEvents();
  /** Kept for "Change card"; the security code is never kept once it was sent. */
  const [card, setCard] = useState<CardValues>(NO_CARD);
  const [code, setCode] = useState<CodeState | null>(null);
  const [focusNumber, setFocusNumber] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem) alertRef.current?.focus();
  }, [problem]);

  const backToCard = (next: Problem | null) => {
    setCode(null);
    setFocusNumber(next === null);
    setProblem(next);
  };

  /** A refusal that isn't about the code itself. */
  const fail = async (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setProblem({ kind: 'failed' });
      return;
    }
    switch (error.code) {
      case 'PAYMENT_DECLINED':
        setProblem({ kind: 'declined' });
        return;
      case 'TEST_CARD_REQUIRED':
        setProblem({ kind: 'testCard' });
        return;
      case 'PAYMENT_CODE_LOCKED':
      case 'PAYMENT_CODE_LIMIT':
        backToCard({ kind: 'locked' });
        return;
      case 'PRICE_CHANGED': {
        const details = priceChangedDetailsSchema.safeParse(error.details);
        onPriceChanged(checkout.totalTnd);
        // The summary shows the new prices; the card form then pays the new total.
        await queryClient.refetchQueries({ queryKey: checkoutKey(lang) });
        backToCard({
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

  /** A code went out: show the code step, with the hold as the server has it now. */
  const showCode = (answer: PaymentChallengeAnswer) => {
    storeCheckout(queryClient, lang, answer.checkout);
    const wait = Date.parse(answer.challenge.resendAt) - Date.parse(answer.checkout.serverNow);
    setCode({ challenge: answer.challenge, resendAt: Date.now() + wait, devCode: devCodeSent() });
    if (answer.holdExtended) toast(t('code.extended'), { tone: 'info' });
  };

  /** Step 1: the card. */
  const start = async (values: CardValues) => {
    setBusy(true);
    setProblem(null);
    try {
      await claimHold(user.id, checkout.id, lang);
      const answer = await apiRequest(startPayment, {
        params: { id: checkout.id },
        body: {
          card: {
            number: digitsOf(values.number),
            expiry: values.expiry,
            securityCode: values.securityCode,
          },
          expectedTotalTnd: checkout.totalTnd,
        },
        language: lang,
      });
      setCard({ ...values, securityCode: '' });
      showCode(answer);
    } catch (error) {
      setCard({ ...values, securityCode: '' });
      await fail(error);
    } finally {
      setBusy(false);
    }
  };

  /** A new code, by SMS or email as before, or by email instead. */
  const resend = async (channel?: 'email'): Promise<boolean> => {
    setProblem(null);
    try {
      const answer = await apiRequest(resendPaymentCode, {
        params: { id: checkout.id },
        body: channel ? { channel } : {},
        language: lang,
      });
      showCode(answer);
      toast(t('code.sentAgain', { to: ltr(answer.challenge.sentTo) }), { tone: 'success' });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PAYMENT_CODE_TOO_SOON') {
        const details = paymentCodeTooSoonDetailsSchema.safeParse(error.details);
        const seconds = details.success ? details.data.retryAfterSeconds : 30;
        setCode((current) => current && { ...current, resendAt: Date.now() + seconds * 1000 });
      } else {
        await fail(error);
      }
      return false;
    }
  };

  /** Step 2: the code; answers the field's error text, or null. */
  const confirm = async (typed: string): Promise<string | null> => {
    setProblem(null);
    try {
      const booking = await apiRequest(confirmPayment, {
        params: { id: checkout.id },
        body: { code: typed },
        headers: { [IDEMPOTENCY_HEADER]: crypto.randomUUID() },
        language: lang,
      });
      queryClient.setQueryData(bookingQuery(lang, booking.id).queryKey, booking);
      void queryClient.invalidateQueries({ queryKey: bookingsKey() });
      void queryClient.invalidateQueries({ queryKey: seatMapQuery(checkout.showtime.id).queryKey });
      await navigate(`/${lang}/bookings/${booking.id}/confirmed`, { replace: true });
      storeCheckout(queryClient, lang, null);
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PAYMENT_CODE_WRONG') {
        const details = paymentCodeWrongDetailsSchema.safeParse(error.details);
        const left = details.success ? details.data.attemptsLeft : 1;
        return t('code.wrong', { count: left, n: formatNumber(left, lang) });
      }
      if (error instanceof ApiError && error.code === 'PAYMENT_CODE_EXPIRED') {
        return t('code.expiredErr');
      }
      await fail(error);
      return null;
    }
  };

  const alert = problem && (
    <div ref={alertRef} tabIndex={-1} className="outline-none">
      <PaymentProblem
        problem={problem}
        onVerified={() => {
          setProblem(null);
        }}
      />
    </div>
  );

  return code ? (
    <CodeStep
      state={code}
      alert={alert}
      onConfirm={confirm}
      onResend={resend}
      onChangeCard={() => {
        backToCard(null);
      }}
    />
  ) : (
    <CardStep
      checkout={checkout}
      user={user}
      initial={card}
      busy={busy}
      focusNumber={focusNumber}
      alert={alert}
      onSubmit={(values) => {
        void start(values);
      }}
    />
  );
}

function PaymentProblem({ problem, onVerified }: { problem: Problem; onVerified: () => void }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const alert = (
    tone: 'danger' | 'warning',
    title: string | undefined,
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
    case 'locked':
      return alert('danger', t('code.lockedTitle'), t('code.locked'));
    case 'testCard':
      return alert('danger', undefined, t('card.errTest', { card: ltr(TEST_CARD_TEXT) }));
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
