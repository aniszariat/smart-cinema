/**
 * Watches the visitor's hold on every page (docs/04 §7): warnings at 2:00 and 1:00, and at 0:00 the
 * seats are forgotten and the visitor is told they were released. The seat map also reports
 * `checkout:expired` events and HOLD_EXPIRED answers here. After sign-in, the guest's hold moves to
 * the account with its timer (docs/04 §8).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useLocale } from '../../app/language';
import { ConfirmDialog } from '../../components/Dialog';
import { useToast } from '../../components/toastContext';
import { ApiError } from '../../lib/api';
import { useAuth } from '../auth/authContext';
import { claimHold } from './claim';
import { dueWarning } from './countdown';
import { HoldEventsContext, useHold, useSecondsLeft } from './hold';
import { currentCheckoutQuery, seatMapQuery, storeCheckout } from './queries';

export function HoldProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { checkout, deadline } = useHold();
  const { user } = useAuth();
  /** The seats just released, while the dialog is open. */
  const [expired, setExpired] = useState<{ showtimeId: string; atPayment: boolean } | null>(null);
  const expiredShowtime = expired?.showtimeId ?? null;

  const expire = useCallback(
    (checkoutId: string, when?: 'payment') => {
      const current = queryClient.getQueryData(currentCheckoutQuery(lang).queryKey);
      if (current?.id !== checkoutId) return;
      storeCheckout(queryClient, lang, null);
      void queryClient.invalidateQueries({ queryKey: seatMapQuery(current.showtime.id).queryKey });
      setExpired({ showtimeId: current.showtime.id, atPayment: when === 'payment' });
    },
    [queryClient, lang],
  );
  const events = useMemo(() => ({ expire }), [expire]);

  // Signed in with a guest's hold: move it to the account.
  const userId = user?.id ?? null;
  const checkoutId = checkout?.id ?? null;
  useEffect(() => {
    if (userId === null || checkoutId === null) return;
    claimHold(userId, checkoutId, lang).catch((error: unknown) => {
      if (error instanceof ApiError && error.code === 'HOLD_EXPIRED') expire(checkoutId);
      else void queryClient.invalidateQueries({ queryKey: currentCheckoutQuery(lang).queryKey });
    });
  }, [userId, checkoutId, lang, expire, queryClient]);

  const close = () => {
    setExpired(null);
  };

  return (
    <HoldEventsContext value={events}>
      {children}
      {checkout && deadline !== null && (
        <HoldTicker key={checkout.id} checkoutId={checkout.id} deadline={deadline} onEnd={expire} />
      )}
      <ConfirmDialog
        open={expiredShowtime !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        icon="clock"
        tone="warning"
        title={t('hold.expiredTitle')}
        description={expired?.atPayment ? t('pay.expiredBody') : t('hold.expiredBody')}
        cancelLabel={t('common.close')}
        onCancel={close}
        confirmLabel={t('hold.chooseAgain')}
        onConfirm={() => {
          if (expiredShowtime !== null)
            void navigate(`/${lang}/showtimes/${expiredShowtime}/seats`);
          close();
        }}
      />
    </HoldEventsContext>
  );
}

/** Counts down one hold: toasts at the warning times, and the end at 0:00. Renders nothing. */
function HoldTicker({
  checkoutId,
  deadline,
  onEnd,
}: {
  checkoutId: string;
  deadline: number;
  onEnd: (checkoutId: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const seconds = useSecondsLeft(deadline);
  const startedWith = useRef<number | null>(null);
  const previous = useRef<number | null>(null);

  useEffect(() => {
    startedWith.current ??= seconds;
    const before = previous.current ?? seconds;
    previous.current = seconds;
    const warning = dueWarning(startedWith.current, before, seconds);
    if (warning === 120) toast(t('hold.warn2'), { tone: 'warning' });
    if (warning === 60) toast(t('hold.warn1'), { tone: 'warning' });
    if (seconds === 0) onEnd(checkoutId);
  }, [seconds, checkoutId, onEnd, t, toast]);

  return null;
}
