import {
  rateFilm,
  removeRating,
  REVIEW_MAX_LENGTH,
  type FilmSummary,
  type MyRating,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { FieldError, TextAreaField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { refreshAfterRating } from './queries';

/**
 * Rate a watched film (docs/01 R-01, BR-12): 1 to 5 stars and an optional short review, one per
 * film, editable and removable.
 */
export function RateSheet({
  film,
  current,
  open,
  onOpenChange,
}: {
  film: Pick<FilmSummary, 'id' | 'title'>;
  current: MyRating | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('rate.title', { film: film.title })}>
      {open && (
        <RateForm
          film={film}
          current={current}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      )}
    </Sheet>
  );
}

function RateForm({
  film,
  current,
  onDone,
}: {
  film: Pick<FilmSummary, 'id' | 'title'>;
  current: MyRating | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const name = useId();
  const errorId = `${name}-error`;
  const [stars, setStars] = useState(current?.stars ?? 0);
  const [review, setReview] = useState(current?.review ?? '');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);

  const failed = (problem: unknown) => {
    const forbidden = problem instanceof ApiError && problem.code === 'FORBIDDEN';
    toast(forbidden ? t('rate.notWatched') : t('auth.error.generic'), { tone: 'danger' });
  };

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (stars === 0) {
          setError(true);
          document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
          return;
        }
        setBusy('save');
        apiRequest(rateFilm, { params: { id: film.id }, body: { stars, review } })
          .then(() => {
            refreshAfterRating(queryClient);
            toast(t('rate.saved'), { tone: 'success' });
            onDone();
          }, failed)
          .finally(() => {
            setBusy(null);
          });
      }}
    >
      <fieldset aria-describedby={error ? errorId : undefined} className="grid gap-2">
        <legend className="mb-2 text-small font-medium">{t('rate.your')}</legend>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="grid size-11 cursor-pointer place-items-center rounded-control has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus"
            >
              <input
                type="radio"
                name={name}
                value={n}
                checked={stars === n}
                onChange={() => {
                  setStars(n);
                  setError(false);
                }}
                className="sr-only"
              />
              <Icon
                name="star"
                size={28}
                className={cx(n <= stars ? 'text-gold' : 'text-border-strong')}
              />
              <span className="sr-only">{t('rate.outOf', { n })}</span>
            </label>
          ))}
          {stars > 0 && (
            <span aria-hidden="true" className="ms-2 text-muted">
              {t('rate.outOf', { n: stars })}
            </span>
          )}
        </div>
        {error && <FieldError id={errorId}>{t('rate.error')}</FieldError>}
      </fieldset>
      <TextAreaField
        label={
          <>
            {t('rate.review')} <span className="font-normal text-muted">{t('field.optional')}</span>
          </>
        }
        rows={4}
        value={review}
        maxLength={REVIEW_MAX_LENGTH}
        onChange={(event) => {
          setReview(event.target.value);
        }}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" loading={busy === 'save'}>
          {t('rate.save')}
        </Button>
        {current && (
          <Button
            variant="ghost"
            loading={busy === 'remove'}
            onClick={() => {
              setBusy('remove');
              apiRequest(removeRating, { params: { id: film.id } })
                .then(() => {
                  refreshAfterRating(queryClient);
                  toast(t('rate.removed'), { tone: 'success' });
                  onDone();
                }, failed)
                .finally(() => {
                  setBusy(null);
                });
            }}
          >
            {t('rate.remove')}
          </Button>
        )}
      </div>
    </form>
  );
}
