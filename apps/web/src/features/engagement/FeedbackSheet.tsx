import {
  feedbackReasonSchema,
  REVIEW_MAX_LENGTH,
  sendFeedback,
  type Booking,
  type FeedbackReason,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { cx } from '../../components/cx';
import { FieldError, TextAreaField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { showtimeWhen } from '../booking/when';
import { bookingsKey } from '../tickets/queries';

const REASONS = feedbackReasonSchema.options;

/**
 * "How was the screening?" (docs/01 R-03, BR-13): about the cinema, not the film. One per booking,
 * within 7 days of the show; a score of 3 or lower needs at least one reason.
 */
export function FeedbackSheet({
  booking,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  booking: Booking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes on closing, since the button that opened the sheet goes away. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('feedback.title')}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {open && (
        <FeedbackForm
          booking={booking}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      )}
    </Sheet>
  );
}

function FeedbackForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const name = useId();
  const reasonsId = `${name}-reasons`;
  const [score, setScore] = useState(0);
  const [reasons, setReasons] = useState<FeedbackReason[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<'score' | 'reason' | null>(null);
  const [busy, setBusy] = useState(false);
  const needsReason = score > 0 && score <= 3;
  const { showtime } = booking;

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (score === 0) {
          setError('score');
          document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
          return;
        }
        if (needsReason && reasons.length === 0) {
          setError('reason');
          document.querySelector<HTMLButtonElement>(`#${CSS.escape(reasonsId)} button`)?.focus();
          return;
        }
        setBusy(true);
        apiRequest(sendFeedback, {
          params: { id: booking.id },
          body: { score, reasons, comment },
        })
          .then(
            () => {
              void queryClient.invalidateQueries({ queryKey: bookingsKey() });
              toast(t('feedback.thanks'), { tone: 'success' });
              onDone();
            },
            (problem: unknown) => {
              const closed = problem instanceof ApiError && problem.code === 'FEEDBACK_CLOSED';
              if (closed) void queryClient.invalidateQueries({ queryKey: bookingsKey() });
              toast(closed ? t('feedback.closed') : t('auth.error.generic'), { tone: 'danger' });
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <p className="text-small text-muted">
        {showtime.film.title} · {showtime.cinema.name}, {showtime.screen.name} ·{' '}
        <span className="num">{showtimeWhen(showtime.startsAt, lang)}</span>
      </p>
      <p className="flex items-center gap-2 rounded-control bg-surface px-3 py-2.5 text-small text-muted">
        <Icon name="info" size={16} />
        <span>{t('feedback.note')}</span>
      </p>
      <fieldset
        aria-describedby={error === 'score' ? `${name}-score-error` : undefined}
        className="grid gap-2"
      >
        <legend className="mb-2 text-small font-medium">{t('feedback.score')}</legend>
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className={cx(
                'grid h-12 cursor-pointer place-items-center rounded-control border text-h3 font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus',
                score === n
                  ? 'border-text bg-text text-bg'
                  : 'border-border-strong text-text hover:bg-hover',
              )}
            >
              <input
                type="radio"
                name={name}
                value={n}
                checked={score === n}
                onChange={() => {
                  setScore(n);
                  if (error === 'score') setError(null);
                }}
                className="sr-only"
              />
              <span aria-hidden="true" className="num">
                {n}
              </span>
              <span className="sr-only">
                {n}, {t(`feedback.score${String(n)}`)}
              </span>
            </label>
          ))}
        </div>
        <div aria-hidden="true" className="flex justify-between text-small text-muted">
          <span>1 · {t('feedback.score1')}</span>
          <span>5 · {t('feedback.score5')}</span>
        </div>
        {error === 'score' && (
          <FieldError id={`${name}-score-error`}>{t('feedback.errorScore')}</FieldError>
        )}
      </fieldset>
      <div className="grid gap-2">
        <p id={`${reasonsId}-label`} className="text-small font-medium">
          {needsReason ? t('feedback.reasonsRequired') : t('feedback.reasonsOptional')}
        </p>
        <div
          id={reasonsId}
          role="group"
          aria-labelledby={`${reasonsId}-label`}
          aria-describedby={error === 'reason' ? `${reasonsId}-error` : undefined}
          className="flex flex-wrap gap-2"
        >
          {REASONS.map((reason) => {
            const on = reasons.includes(reason);
            return (
              <Chip
                key={reason}
                pressed={on}
                onClick={() => {
                  setReasons(on ? reasons.filter((r) => r !== reason) : [...reasons, reason]);
                  if (error === 'reason') setError(null);
                }}
              >
                {t(`feedback.reason.${reason}`)}
              </Chip>
            );
          })}
        </div>
        {error === 'reason' && (
          <FieldError id={`${reasonsId}-error`}>{t('feedback.errorReason')}</FieldError>
        )}
      </div>
      <TextAreaField
        label={
          <>
            {t('feedback.comment')}{' '}
            <span className="font-normal text-muted">{t('field.optional')}</span>
          </>
        }
        rows={3}
        value={comment}
        maxLength={REVIEW_MAX_LENGTH}
        onChange={(event) => {
          setComment(event.target.value);
        }}
      />
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {t('feedback.send')}
      </Button>
    </form>
  );
}
