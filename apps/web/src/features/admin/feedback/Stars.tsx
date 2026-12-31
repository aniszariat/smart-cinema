import { useTranslation } from 'react-i18next';

import { cx } from '../../../components/cx';
import { Icon } from '../../../components/Icon';

/** A score out of 5 as five stars, read out as "Rated 2 out of 5". */
export function Stars({ score, size = 14 }: { score: number; size?: number }) {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t('rating.label', { score })}
      className="inline-flex shrink-0 gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon
          key={star}
          name="star"
          size={size}
          className={cx(star <= score ? 'text-gold' : 'text-border-strong')}
        />
      ))}
    </span>
  );
}
