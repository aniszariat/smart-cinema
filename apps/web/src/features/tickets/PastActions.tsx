import type { Booking } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { FeedbackSheet } from '../engagement/FeedbackSheet';
import { myFilmsQuery } from '../engagement/queries';
import { RateSheet } from '../engagement/RateSheet';

/**
 * After the show (docs/01 R-01, R-03): rate the film, and say how the screening was while feedback
 * is open. Nothing for a cancelled or upcoming booking.
 */
export function PastActions({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const films = useQuery(myFilmsQuery());
  const [rating, setRating] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const rateButton = useRef<HTMLButtonElement>(null);
  if (booking.status !== 'confirmed' || booking.upcoming) return null;
  const { film } = booking.showtime;
  const mine = films.data?.ratings.find((r) => r.filmId === film.id) ?? null;
  // The feedback button is gone once feedback is sent: focus goes to the rating button instead.
  const returnFocus = (event: Event) => {
    event.preventDefault();
    rateButton.current?.focus();
  };

  return (
    <>
      <Button
        ref={rateButton}
        size="sm"
        aria-label={mine ? t('rate.editLabel', { film: film.title, n: mine.stars }) : undefined}
        onClick={() => {
          setRating(true);
        }}
      >
        {mine && <Icon name="star" size={16} className="text-gold" />}
        {mine ? t('rate.yours', { n: mine.stars }) : t('tickets.rate')}
      </Button>
      {booking.feedback ? (
        <span className="inline-flex items-center gap-1.5 text-small text-success">
          <Icon name="check" size={16} />
          {t('tickets.feedbackSent')}
        </span>
      ) : booking.feedbackOpen ? (
        <Button
          size="sm"
          onClick={() => {
            setFeedback(true);
          }}
        >
          {t('tickets.feedback')}
        </Button>
      ) : (
        <span className="text-small text-muted">{t('tickets.feedbackClosed')}</span>
      )}
      <RateSheet film={film} current={mine} open={rating} onOpenChange={setRating} />
      <FeedbackSheet
        booking={booking}
        open={feedback}
        onOpenChange={setFeedback}
        onCloseAutoFocus={returnFocus}
      />
    </>
  );
}
