import type { AgeRating } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { Badge } from '../../components/Badge';

export function AgeBadge({ age, onMedia = false }: { age: AgeRating; onMedia?: boolean }) {
  const { t } = useTranslation();
  return (
    <Badge variant={onMedia ? 'on-media' : 'outline'}>
      {age === 'all' ? t('age.all') : <span dir="ltr">{age}+</span>}
    </Badge>
  );
}
