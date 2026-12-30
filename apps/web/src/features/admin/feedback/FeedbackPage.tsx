import {
  feedbackReasonSchema,
  feedbackStatusSchema,
  idSchema,
  isoDateSchema,
  type AdminFeedback,
} from '@smart-cinema/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { cx } from '../../../components/cx';
import { SelectField, TextField } from '../../../components/Field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/Tabs';
import { formatNumber } from '../../../lib/format';
import { adminCinemaQuery } from '../cinemas/queries';
import { formatMoment } from '../format';
import { useAdminT } from '../i18n';
import { adminCinemasQuery } from '../queries';
import { useAdminScope } from '../scope';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { useMinute } from '../showtimes/clock';
import { FeedbackDetail } from './FeedbackDetail';
import { FeedbackState, ReasonChips } from './FeedbackState';
import { feedbackInboxQuery, type FeedbackFilters } from './queries';
import { Stars } from './Stars';

const TABS = ['new', 'acknowledged', 'resolved', 'all'] as const;
type Tab = (typeof TABS)[number];
const REASONS = feedbackReasonSchema.options;

/** The detail sits beside the list from this width, under it below it. */
const SIDE_BY_SIDE = '(min-width: 80rem)';

/**
 * AD-09: what customers said about the screening itself (not the film), by status: new, then
 * acknowledged, then resolved. Filters by cinema (the top bar's), screen, reason and the day it
 * was sent, kept in the address with the status; each review is acknowledged or resolved and
 * keeps one internal note.
 */
export function FeedbackPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { isSuper, cinemaId, setCinemaId } = useAdminScope();
  const [params, setParams] = useSearchParams();
  const asked = params.get('status');
  const tab: Tab = asked === 'all' ? 'all' : (feedbackStatusSchema.safeParse(asked).data ?? 'new');
  const screenId = idSchema.safeParse(params.get('screen')).data;
  const reason = feedbackReasonSchema.safeParse(params.get('reason')).data;
  const from = isoDateSchema.safeParse(params.get('from')).data;
  const to = isoDateSchema.safeParse(params.get('to')).data;

  const cinemas = useQuery({ ...adminCinemasQuery(lang), enabled: isSuper }).data?.cinemas;
  const screens = useQuery({
    ...adminCinemaQuery(cinemaId ?? '', lang),
    enabled: cinemaId !== undefined,
  }).data?.screens;

  const filters: FeedbackFilters = {
    ...(cinemaId ? { cinemaId } : {}),
    ...(cinemaId && screenId ? { screenId } : {}),
    ...(reason ? { reason } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(tab === 'all' ? {} : { status: tab }),
  };
  const inbox = useInfiniteQuery(feedbackInboxQuery(lang, filters));
  const items = inbox.data?.pages.flatMap((page) => page.items) ?? [];
  const first = inbox.data?.pages[0];

  // The review shown in full: the one picked for these filters, else the first.
  const filterKey = JSON.stringify(filters);
  const [picked, setPicked] = useState<{ key: string; item: AdminFeedback } | null>(null);
  const selected = picked?.key === filterKey ? picked.item : items[0];

  const update = (changes: Record<string, string | undefined>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: true },
    );
  };

  const detail = useRef<HTMLElement>(null);
  const pick = (item: AdminFeedback) => {
    setPicked({ key: filterKey, item });
    if (!window.matchMedia(SIDE_BY_SIDE).matches) {
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start' }));
    }
  };

  const filtered =
    screenId !== undefined || reason !== undefined || from !== undefined || to !== undefined;
  const backwards = from !== undefined && to !== undefined && from > to;

  return (
    <AdminPage title={t('nav.feedback')} lead={t('feedback.lead')}>
      <form
        aria-label={t('feedback.filters')}
        onSubmit={(event) => {
          event.preventDefault();
        }}
        className="flex flex-wrap items-start gap-4"
      >
        {isSuper && (
          <SelectField
            label={t('topbar.cinema')}
            value={cinemaId ?? ''}
            onChange={(event) => {
              setCinemaId(event.target.value || undefined);
              update({ screen: undefined });
            }}
            className="w-full sm:w-52"
          >
            <option value="">{t('topbar.allCinemas')}</option>
            {cinemas?.map((cinema) => (
              <option key={cinema.id} value={cinema.id}>
                {cinema.isActive ? cinema.name : t('topbar.inactive', { name: cinema.name })}
              </option>
            ))}
            {!cinemas && cinemaId && <option value={cinemaId}>…</option>}
          </SelectField>
        )}
        <SelectField
          label={t('feedback.screen')}
          value={cinemaId ? (screenId ?? '') : ''}
          disabled={cinemaId === undefined}
          hint={cinemaId === undefined ? t('feedback.screenHint') : undefined}
          onChange={(event) => {
            update({ screen: event.target.value || undefined });
          }}
          className="w-full sm:w-44"
        >
          <option value="">{t('feedback.allScreens')}</option>
          {screens?.map((screen) => (
            <option key={screen.id} value={screen.id}>
              {screen.name}
            </option>
          ))}
          {!screens && screenId && <option value={screenId}>…</option>}
        </SelectField>
        <SelectField
          label={t('feedback.reason')}
          value={reason ?? ''}
          onChange={(event) => {
            update({ reason: event.target.value || undefined });
          }}
          className="w-full sm:w-48"
        >
          <option value="">{t('feedback.allReasons')}</option>
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`feedback.reason.${r}`, { ns: 'translation' })}
            </option>
          ))}
        </SelectField>
        <TextField
          type="date"
          label={t('feedback.from')}
          value={from ?? ''}
          max={to}
          onChange={(event) => {
            update({ from: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-44"
        />
        <TextField
          type="date"
          label={t('feedback.to')}
          value={to ?? ''}
          min={from}
          error={backwards ? t('feedback.backwards') : undefined}
          onChange={(event) => {
            update({ to: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-44"
        />
      </form>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          update({ status: value === 'new' ? undefined : value });
        }}
      >
        <TabsList aria-label={t('feedback.statusLabel')} className="mt-0 mb-6">
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`feedback.tab.${key}`)}{' '}
              {first && (
                <span className="ms-2 rounded-full bg-surface-raised px-2 py-0.5 text-caption font-semibold tabular-nums">
                  {formatNumber(first.counts[key], lang)}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent
          value={tab}
          className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          <section
            aria-label={t('feedback.list')}
            className={cx(
              'min-w-0 rounded-card border border-border bg-surface',
              !inbox.data && 'p-5',
            )}
          >
            <Loaded query={inbox}>
              {() => (
                <>
                  {items.length === 0 ? (
                    <p className="px-5 py-8 text-center text-muted">
                      {tab === 'new' && !filtered ? (
                        t('feedback.noneNew')
                      ) : (
                        <>
                          {t('feedback.none')}{' '}
                          {filtered && (
                            <button
                              type="button"
                              className="font-medium text-text underline underline-offset-4"
                              onClick={() => {
                                update({
                                  screen: undefined,
                                  reason: undefined,
                                  from: undefined,
                                  to: undefined,
                                });
                              }}
                            >
                              {t('feedback.clear')}
                            </button>
                          )}
                        </>
                      )}
                    </p>
                  ) : (
                    <ul>
                      {items.map((item) => (
                        <li key={item.id} className="border-b border-border last:border-b-0">
                          <FeedbackItem
                            item={item}
                            selected={item.id === selected?.id}
                            showCinema={isSuper && cinemaId === undefined}
                            onPick={pick}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {first && items.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-small text-muted">
                      <p>
                        {t('feedback.shown', {
                          shown: formatNumber(items.length, lang),
                          total: formatNumber(first.total, lang),
                        })}
                      </p>
                      {inbox.hasNextPage && (
                        <Button
                          size="sm"
                          loading={inbox.isFetchingNextPage}
                          onClick={() => void inbox.fetchNextPage()}
                        >
                          {t('feedback.more')}
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </Loaded>
          </section>
          {selected && (
            <FeedbackDetail
              key={selected.id}
              ref={detail}
              item={selected}
              showCinema={isSuper}
              onSaved={(item) => {
                setPicked({ key: filterKey, item });
              }}
            />
          )}
        </TabsContent>
      </Tabs>
    </AdminPage>
  );
}

function FeedbackItem({
  item,
  selected,
  showCinema,
  onPick,
}: {
  item: AdminFeedback;
  selected: boolean;
  showCinema: boolean;
  onPick: (item: AdminFeedback) => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const now = new Date(useMinute());
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        onPick(item);
      }}
      className={cx(
        'relative grid w-full cursor-pointer gap-2 px-4 py-3.5 text-start transition-colors hover:bg-hover sm:px-5',
        selected && 'bg-hover',
      )}
    >
      {selected && (
        <span aria-hidden="true" className="absolute inset-y-0 start-0 w-0.5 bg-brand" />
      )}
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-2">
          <Stars score={item.score} />
          <span className="truncate text-small font-semibold">
            {showCinema ? `${item.cinema.name} · ${item.screen.name}` : item.screen.name}
          </span>
        </span>
        <span className="text-caption text-muted tabular-nums">
          {formatMoment(item.createdAt, now, lang, t)}
        </span>
      </span>
      <span
        dir={item.comment ? 'auto' : undefined}
        className={cx('line-clamp-2 text-small', !item.comment && 'text-muted')}
      >
        {item.comment ?? t('feedback.noComment')}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <ReasonChips reasons={item.reasons} />
        <FeedbackState status={item.status} />
      </span>
    </button>
  );
}
