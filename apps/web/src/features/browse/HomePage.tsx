import { getHealth, type Locale } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ApiError, apiRequest } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { parseMockAreas } from '../../mocks/areas';

const mockedAreas = import.meta.env.DEV ? parseMockAreas(import.meta.env.VITE_MOCK_AREAS) : [];

/** Phase 0 placeholder: proves the app answers a request through the API client. F1 builds the home page. */
export function HomePage() {
  const { t } = useTranslation();
  const { lang } = useParams() as { lang: Locale };
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => apiRequest(getHealth, { signal }),
  });

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-prose">
        <h1 className="text-h1">{t('app.name')}</h1>
        <p className="mt-2 text-muted">{t('home.intro')}</p>

        <p
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3"
          role="status"
          data-testid="api-status"
        >
          <span className="font-semibold">{t('home.api.label')}</span>
          {health.isPending && <span className="text-muted">{t('home.api.loading')}</span>}
          {health.isSuccess && (
            <span className="text-success">
              {t('home.api.ok', { time: formatTime(health.data.time, lang) })}
            </span>
          )}
          {health.isError && (
            <span className="text-danger">
              {t('home.api.error')}
              {health.error instanceof ApiError && (
                <code className="ms-2 text-sm text-muted">{health.error.code}</code>
              )}
            </span>
          )}
        </p>

        {mockedAreas.length > 0 && (
          <p className="mt-3 text-sm text-muted" data-testid="mock-areas">
            {t('home.mock')} <bdi>{mockedAreas.join(', ')}</bdi>
          </p>
        )}
      </div>
    </section>
  );
}
