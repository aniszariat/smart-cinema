import type { RecommendationReason } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { reasonText } from './reasonText';

/** Why a film is suggested, under its poster (docs/05 §A4). */
export function ReasonLine({
  reason,
  className,
}: {
  reason: RecommendationReason;
  className?: string;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  return (
    <span className={cx('flex items-start gap-1.5 text-small text-muted', className)}>
      <Icon name="spark" size={16} className="mt-0.5 shrink-0 text-gold" />
      <span>{reasonText(reason, t, lang)}</span>
    </span>
  );
}
