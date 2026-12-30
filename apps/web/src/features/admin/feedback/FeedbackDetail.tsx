import {
  NOTE_MAX_LENGTH,
  updateAdminFeedback,
  type AdminFeedback,
  type FeedbackStatus,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type Ref } from 'react';
import { Link } from 'react-router';

import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { TextAreaField } from '../../../components/Field';
import { useToast } from '../../../components/toastContext';
import { apiRequest } from '../../../lib/api';
import { failure } from '../../auth/useFormAlert';
import { formatDayTime } from '../format';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { FeedbackState, ReasonChips } from './FeedbackState';
import { refreshFeedback } from './queries';
import { Stars } from './Stars';

/**
 * One review in full: the score, reasons and comment, who sent it about which booking, the status
 * buttons and the internal note, which the customer never sees.
 */
export function FeedbackDetail({
  item,
  showCinema,
  onSaved,
  ref,
}: {
  item: AdminFeedback;
  showCinema: boolean;
  onSaved: (item: AdminFeedback) => void;
  ref?: Ref<HTMLElement>;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const queryClient = useQueryClient();
  const toast = useToast();
  const titleId = useId();
  const [draft, setDraft] = useState(item.managerNote ?? '');
  const [busy, setBusy] = useState<'status' | 'note' | null>(null);
  const saved = item.managerNote ?? '';
  const changed = draft.trim() !== saved;

  const save = async (
    body: { status: FeedbackStatus } | { managerNote: string },
    message: string,
  ) => {
    setBusy('status' in body ? 'status' : 'note');
    try {
      const next = await apiRequest(updateAdminFeedback, {
        params: { id: item.id },
        body,
        language: lang,
      });
      onSaved(next);
      if ('managerNote' in body) setDraft(next.managerNote ?? '');
      toast(message, { tone: 'success' });
      await refreshFeedback(queryClient);
    } catch (error) {
      toast(t(failure(error, {}), { ns: 'translation' }), { tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const where = showCinema ? `${item.cinema.name} · ${item.screen.name}` : item.screen.name;
  const show = [item.film.title, formatDayTime(item.startsAt, lang, true), item.format].join(' · ');

  return (
    <article
      ref={ref}
      aria-labelledby={titleId}
      className="grid min-w-0 scroll-mt-20 gap-5 rounded-card border border-border bg-surface p-5 sm:p-6 xl:sticky xl:top-20"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="font-heading text-h3 font-semibold">
            {where}
          </h2>
          <p className="text-small text-muted tabular-nums">{show}</p>
        </div>
        <FeedbackState status={item.status} />
      </div>
      <div className="flex items-center gap-3">
        <Stars score={item.score} size={20} />
        <span aria-hidden="true" className="text-small text-muted">
          {t('feedback.outOf5', { score: item.score })}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ReasonChips reasons={item.reasons} />
      </div>
      {item.comment ? (
        <blockquote dir="auto" className="border-s-2 border-border-strong ps-4 text-body">
          {item.comment}
        </blockquote>
      ) : (
        <p className="text-muted">{t('feedback.noComment')}</p>
      )}
      <p className="text-small text-muted">
        {item.customerName} · {t('feedback.bookingWord')}{' '}
        <Link
          to={path(
            `bookings?q=${encodeURIComponent(item.booking.reference)}&booking=${item.booking.id}`,
          )}
          className="font-medium text-link underline-offset-4 hover:underline"
          aria-label={t('feedback.openBooking', { reference: item.booking.reference })}
        >
          <bdi>{item.booking.reference}</bdi>
        </Link>{' '}
        · {t('feedback.sent', { when: formatDayTime(item.createdAt, lang) })}
      </p>
      <div className="flex flex-wrap gap-2">
        {item.status === 'new' && (
          <Button
            variant="primary"
            loading={busy === 'status'}
            onClick={() => void save({ status: 'acknowledged' }, t('feedback.acknowledgedToast'))}
          >
            {t('feedback.acknowledge')}
          </Button>
        )}
        {item.status !== 'resolved' && (
          <Button
            loading={busy === 'status'}
            onClick={() => void save({ status: 'resolved' }, t('feedback.resolvedToast'))}
          >
            {t('feedback.resolve')}
          </Button>
        )}
        {item.status === 'resolved' && (
          <Button
            loading={busy === 'status'}
            onClick={() => void save({ status: 'acknowledged' }, t('feedback.reopenedToast'))}
          >
            {t('feedback.reopen')}
          </Button>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!changed) return;
          const note = draft.trim();
          void save({ managerNote: note }, t(note ? 'feedback.noteSaved' : 'feedback.noteCleared'));
        }}
        className="grid gap-3 border-t border-border pt-5"
      >
        <TextAreaField
          label={
            <>
              <span className="font-semibold">{t('feedback.note')}</span>{' '}
              <span className="text-muted">· {t('feedback.noteHint')}</span>
            </>
          }
          value={draft}
          maxLength={NOTE_MAX_LENGTH}
          placeholder={t('feedback.notePlaceholder')}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption text-muted">
            {item.handledBy && item.handledAt
              ? t('feedback.handled', {
                  name: item.handledBy,
                  when: formatDayTime(item.handledAt, lang),
                })
              : t('feedback.notHandled')}
          </p>
          <Button type="submit" disabled={!changed} loading={busy === 'note'}>
            {t('feedback.saveNote')}
          </Button>
        </div>
      </form>
    </article>
  );
}
