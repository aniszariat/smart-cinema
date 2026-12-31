import { getAdminFeedback, type Locale } from '@smart-cinema/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { useLocale } from '../../../app/language';
import { Icon } from '../../../components/Icon';
import { apiRequest } from '../../../lib/api';
import { formatTime, formatTimeAgo } from '../../../lib/format';
import { useAdminT } from '../i18n';
import { adminKey, newFeedbackQuery } from '../queries';
import { useAdminScope } from '../scope';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';

/** Reviews shown on the dashboard; the inbox has the rest. */
const LATEST = 3;

const latestQuery = (language: Locale, cinemaId?: string) =>
  queryOptions({
    queryKey: adminKey('feedback', 'latest', language, cinemaId ?? 'all'),
    queryFn: ({ signal }) =>
      apiRequest(getAdminFeedback, {
        query: { pageSize: LATEST, ...(cinemaId ? { cinemaId } : {}) },
        language,
        signal,
      }),
    staleTime: 60_000,
  });

/** The newest screening reviews, and a way into the inbox with how many are new. */
export function LatestFeedback() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const latest = useQuery(latestQuery(lang, cinemaId));
  const fresh = useQuery(newFeedbackQuery(lang, cinemaId)).data;
  // Times are worded as of the last refresh.
  const now = new Date(latest.dataUpdatedAt);
  return (
    <Panel title={t('dashboard.latestFeedback')} className="flex-[1_1_20rem]">
      <Loaded
        query={latest}
        isEmpty={(page) => page.items.length === 0}
        empty={t('dashboard.noFeedback')}
      >
        {(page) => (
          <ul className="grid gap-4">
            {page.items.map((item) => (
              <li key={item.id} className="grid gap-1.5 border-b border-border pb-4">
                <div className="flex flex-wrap items-center gap-2 text-caption">
                  <span className="inline-flex items-center gap-1 text-small font-semibold">
                    <Icon name="star" size={14} className="text-gold" />
                    <span className="sr-only">
                      {t('rating.label', { ns: 'translation', score: item.score })}
                    </span>
                    <span aria-hidden="true">{item.score}</span>
                  </span>
                  {(item.reasons.length > 0 ? item.reasons : [null]).map((reason) => (
                    <span
                      key={reason ?? 'none'}
                      className="rounded-full border border-border-strong px-2 py-0.5"
                    >
                      {reason
                        ? t(`feedback.reason.${reason}`, { ns: 'translation' })
                        : t('dashboard.noProblem')}
                    </span>
                  ))}
                  <span className="text-muted">
                    {item.cinema.name} · {item.screen.name} · {formatTime(item.startsAt, lang)}
                  </span>
                </div>
                <p className={item.comment ? 'text-small' : 'text-small text-muted'}>
                  {item.comment ?? t('dashboard.noComment')}
                </p>
                <span className="text-caption text-muted">
                  {formatTimeAgo(item.createdAt, now, lang)} · {t(`feedbackStatus.${item.status}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      <Link
        to="feedback"
        className="mt-4 inline-block text-small font-medium text-link hover:underline"
      >
        {fresh === undefined
          ? t('dashboard.openInboxPlain')
          : t('dashboard.openInbox', { count: fresh })}
      </Link>
    </Panel>
  );
}
