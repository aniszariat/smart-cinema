import type { Checkout } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router';

import { useLocale } from '../../app/language';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { formatCountdown, WARNING_SECONDS } from './countdown';
import { useHold, useSecondsLeft } from './hold';

/**
 * The header's reminder of a hold in progress: the time left, linking back to the seats. Hidden on
 * those seats' own map and on the checkout, which show the countdown themselves.
 */
export function HoldChip() {
  const { checkout, deadline } = useHold();
  const seatsPage = useMatch('/:lang/showtimes/:id/seats');
  const checkoutPage = useMatch('/:lang/checkout/*');
  if (!checkout || deadline === null) return null;
  if (checkoutPage || seatsPage?.params.id === checkout.showtime.id) return null;
  return <HoldChipLink checkout={checkout} deadline={deadline} />;
}

function HoldChipLink({ checkout, deadline }: { checkout: Checkout; deadline: number }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const seconds = useSecondsLeft(deadline);
  const time = formatCountdown(seconds);
  return (
    <Link
      to={`/${lang}/showtimes/${checkout.showtime.id}/seats`}
      aria-label={t('hold.chip', { time })}
      className={cx(
        'num inline-flex min-h-10 items-center gap-1.5 rounded-full border bg-surface px-3 text-small font-semibold whitespace-nowrap no-underline',
        seconds <= WARNING_SECONDS
          ? 'border-warning text-warning'
          : 'border-border-strong text-text',
      )}
    >
      <Icon name="clock" size={16} />
      <span>{time}</span>
      <span className="hidden font-medium text-muted md:inline">
        · {t('seats.count', { count: checkout.seats.length })}
      </span>
    </Link>
  );
}
