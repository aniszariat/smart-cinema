import type { Locale } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { formatNumber } from '../lib/format';
import { cx } from './cx';
import { Icon } from './Icon';

/** A film's average rating out of 5, with the number of ratings when it's given. */
export function RatingStars({
  average,
  count,
  className,
}: {
  average: number;
  count?: number;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language as Locale;
  const score = formatNumber(average, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const scoreLabel = t('rating.label', { score });
  const label =
    count === undefined
      ? scoreLabel
      : t('rating.withCount', {
          label: scoreLabel,
          ratings: t('rating.count', { count, n: formatNumber(count, locale) }),
        });
  return (
    <span role="img" aria-label={label} className={cx('inline-flex items-center gap-1', className)}>
      <Icon name="star" size={16} className="text-gold" />
      <span aria-hidden="true" className="num font-semibold">
        {score}
      </span>
      {count !== undefined && (
        <span aria-hidden="true" className="num text-muted">
          ({formatNumber(count, locale)})
        </span>
      )}
    </span>
  );
}
