import type { Checkout, CheckoutSeat } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { ConfirmDialog } from '../../components/Dialog';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { formatPrice } from '../../lib/format';
import { useAuth } from '../auth/authContext';
import { useAuthSheet } from '../auth/authSheetContext';
import { BookingSteps } from '../booking/BookingSteps';
import { formatCountdown, WARNING_SECONDS } from '../booking/countdown';
import { useHold, useSecondsLeft } from '../booking/hold';
import { useReleaseOnClose } from '../booking/live';
import { currentCheckoutQuery } from '../booking/queries';
import { seatNames } from '../booking/useSeatHold';
import { showtimeWhen } from '../booking/when';
import { AgeBadge } from '../browse/AgeBadge';
import { Poster } from '../browse/Poster';
import { QueryError } from '../browse/QueryError';
import { versionLabels } from '../browse/versions';
import { PayCard } from './PayCard';

/**
 * Checkout (docs/06 §9, docs/01 P-02, P-03): the booking summary and the countdown. A guest is asked
 * to sign in or create an account; the seats and their timer are kept. Signed in, the customer pays
 * (simulated) and lands on the confirmation page.
 */
export function CheckoutPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const { checkoutId = '' } = useParams();
  /** The film whose sales closed during payment, while the dialog says so. */
  const [closedFilm, setClosedFilm] = useState<string | null>(null);
  const hold = useQuery(currentCheckoutQuery(lang));
  const checkout = hold.data ?? null;
  const title = t('checkout.title');
  useDocumentTitle(checkout ? `${title} · ${checkout.showtime.film.title}` : title);

  if (hold.isError) {
    return (
      <div className={containerClass}>
        <QueryError className="my-8" onRetry={() => void hold.refetch()} />
      </div>
    );
  }
  if (hold.isPending) return <CheckoutLoading />;
  // An old link while seats are held for another checkout: show the one that counts.
  if (checkout && checkout.id !== checkoutId) {
    return <Navigate replace to={`/${lang}/checkout/${checkout.id}`} />;
  }
  const closeClosed = () => {
    setClosedFilm(null);
  };
  return (
    <div className={cx(containerClass, 'max-w-2xl')}>
      <BookingSteps current="payment" />
      {checkout ? (
        <CheckoutView key={checkout.id} checkout={checkout} onSalesClosed={setClosedFilm} />
      ) : (
        <NoHold />
      )}
      <ConfirmDialog
        open={closedFilm !== null}
        onOpenChange={(open) => {
          if (!open) closeClosed();
        }}
        icon="clock"
        tone="warning"
        title={t('pay.closedTitle')}
        description={t('pay.closed')}
        cancelLabel={t('common.close')}
        onCancel={closeClosed}
        confirmLabel={t('pay.otherTimes')}
        onConfirm={() => {
          if (closedFilm !== null) void navigate(`/${lang}/films/${closedFilm}`);
          closeClosed();
        }}
      />
    </div>
  );
}

function CheckoutView({
  checkout,
  onSalesClosed,
}: {
  checkout: Checkout;
  onSalesClosed: (filmSlug: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { status, user } = useAuth();
  const sheet = useAuthSheet();
  /** The total before a price change found at payment, struck through in the summary. */
  const [previousTotal, setPreviousTotal] = useState<number | null>(null);
  useReleaseOnClose(checkout.showtime.id);
  // A guest arriving here is asked to sign in at once (docs/01 P-02).
  const guest = status === 'signedOut';
  useEffect(() => {
    if (guest) sheet.open('signIn');
  }, [guest, sheet]);

  return (
    <>
      <h1 className="mb-4 text-h1">{t('checkout.title')}</h1>
      <Summary checkout={checkout} previousTotal={previousTotal} />
      <HoldLine />
      {user ? (
        <PayCard
          checkout={checkout}
          user={user}
          onPriceChanged={setPreviousTotal}
          onSalesClosed={onSalesClosed}
        />
      ) : guest ? (
        <SignCard />
      ) : (
        <Skeleton className="mt-4 h-44 w-full rounded-card" />
      )}
      <Link
        to={`/${lang}/showtimes/${checkout.showtime.id}/seats`}
        className="group mt-4 inline-flex min-h-11 items-center gap-2 text-text no-underline"
      >
        <Icon name="arrow-start" size={20} />
        <span className="group-hover:underline">{t('checkout.change')}</span>
      </Link>
    </>
  );
}

function SignCard() {
  const { t } = useTranslation();
  const sheet = useAuthSheet();
  const signId = useId();
  return (
    <Card asChild className="mt-4 grid gap-3 p-5">
      <section aria-labelledby={signId}>
        <h2 id={signId} className="font-body text-h3">
          {t('checkout.signTitle')}
        </h2>
        <p className="text-muted">{t('checkout.signBody')}</p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            onClick={() => {
              sheet.open('signIn');
            }}
          >
            {t('auth.signIn')}
          </Button>
          <Button
            onClick={() => {
              sheet.open('register');
            }}
          >
            {t('auth.register')}
          </Button>
        </div>
      </section>
    </Card>
  );
}

function Summary({
  checkout,
  previousTotal,
}: {
  checkout: Checkout;
  previousTotal: number | null;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const titleId = useId();
  const { showtime } = checkout;
  const version = versionLabels(showtime, t);
  return (
    <Card asChild className="grid gap-4 p-5">
      <section aria-labelledby={titleId}>
        <div className="flex items-start gap-4">
          <div className="w-18 shrink-0">
            <Poster film={showtime.film} eager />
          </div>
          <div className="grid gap-2">
            <h2 id={titleId} className="font-body text-h3">
              {showtime.film.title}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <AgeBadge age={showtime.film.ageRating} />
              <Badge variant="solid">{showtime.format}</Badge>
              <Badge title={version.long}>{version.short}</Badge>
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
          <dt className="text-muted">{t('checkout.cinema')}</dt>
          <dd>{showtime.cinema.name}</dd>
          <dt className="text-muted">{t('checkout.screen')}</dt>
          <dd>{showtime.screen.name}</dd>
          <dt className="text-muted">{t('checkout.when')}</dt>
          <dd className="num">{showtimeWhen(showtime.startsAt, lang)}</dd>
          <dt className="text-muted">{t('checkout.seats')}</dt>
          <dd className="grid gap-1">
            {seatGroups(checkout.seats).map((group) => (
              <span key={group.type} className="flex flex-wrap justify-between gap-x-3">
                <span>
                  {seatNames(group.seats)} · {t(`seats.type.${group.type}`)}
                </span>
                <span className="num text-muted">
                  {t('checkout.each', { price: formatPrice(group.priceTnd, lang) })}
                </span>
              </span>
            ))}
          </dd>
        </dl>
        <div className="flex items-baseline justify-between border-t border-border pt-4">
          <span className="font-medium">{t('checkout.total')}</span>
          <span>
            {previousTotal !== null && previousTotal !== checkout.totalTnd && (
              <s className="num me-1.5 text-[0.9375rem] text-muted">
                {formatPrice(previousTotal, lang)}
              </s>
            )}
            <strong className="num text-h3">{formatPrice(checkout.totalTnd, lang)}</strong>
          </span>
        </div>
      </section>
    </Card>
  );
}

/** Seats of one type together, each with its own price: "F7, F8 · standard, 12 TND each". */
function seatGroups(seats: CheckoutSeat[]) {
  const groups = new Map<CheckoutSeat['type'], { priceTnd: number; seats: CheckoutSeat[] }>();
  for (const seat of seats) {
    const group = groups.get(seat.type) ?? { priceTnd: seat.priceTnd, seats: [] };
    group.seats.push(seat);
    groups.set(seat.type, group);
  }
  return [...groups].map(([type, group]) => ({ type, ...group }));
}

/** "Your seats are held for 7:42", in the warning colour from 2:00. */
function HoldLine() {
  const { deadline } = useHold();
  return deadline === null ? null : <HoldCountdown deadline={deadline} />;
}

function HoldCountdown({ deadline }: { deadline: number }) {
  const { t } = useTranslation();
  const seconds = useSecondsLeft(deadline);
  const warn = seconds <= WARNING_SECONDS;
  return (
    <p
      className={cx(
        'mt-4 flex items-center gap-2.5 rounded-card border bg-surface px-4 py-3',
        warn ? 'border-warning text-warning' : 'border-border',
      )}
    >
      <Icon name="clock" size={20} />
      <span>
        {t('checkout.held')}{' '}
        <strong className="num" data-testid="hold-timer">
          {formatCountdown(seconds)}
        </strong>
      </span>
    </p>
  );
}

function NoHold() {
  const { t } = useTranslation();
  const lang = useLocale();
  return (
    <EmptyState
      icon="ticket"
      className="mt-6"
      title={t('checkout.none')}
      action={
        <Button asChild>
          <Link to={`/${lang}/films`}>{t('checkout.noneCta')}</Link>
        </Button>
      }
    />
  );
}

function CheckoutLoading() {
  return (
    <div className={cx(containerClass, 'max-w-2xl')} aria-busy="true">
      <Skeleton className="my-5 h-6 w-64" />
      <Skeleton className="mb-4 h-10 w-72" />
      <Skeleton className="h-72 w-full rounded-card" />
      <Skeleton className="mt-4 h-12 w-full rounded-card" />
    </div>
  );
}
