import { useTranslation } from 'react-i18next';

import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';

/** A request failed (network or server): say so and offer to try again. */
export function QueryError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <Alert
      tone="danger"
      role="alert"
      className={className}
      title={t('errors.loadTitle')}
      action={
        <Button size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      }
    >
      {t('errors.loadBody')}
    </Alert>
  );
}
