import { setFavouriteGenres, type Booking } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { Chip } from '../../components/Chip';
import { cx } from '../../components/cx';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { formatList } from '../../lib/format';
import { useAuth } from '../auth/authContext';
import { RequireAuth } from '../auth/AuthPages';
import { VerifyBanner } from '../auth/VerifyBanner';
import { BookingSteps } from '../booking/BookingSteps';
import { genresQuery } from '../browse/queries';
import { QueryError } from '../browse/QueryError';
import { CalendarButton } from './CalendarButton';
import { useCancelRule } from './cancelRule';
import { bookingQuery, bookingsQuery } from './queries';
import { TicketCard } from './TicketCard';

/**
 * After payment (docs/06 §9): the e-ticket, "Add to calendar", the cancellation rule, and after the
 * first booking the favourite-genres question (docs/01 A-02).
 */
export function ConfirmationPage() {
  const { t } = useTranslation();
  return (
    <RequireAuth gate={t('auth.gate.tickets')}>
      <Confirmation />
    </RequireAuth>
  );
}

function Confirmation() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { bookingId = '' } = useParams();
  const result = useQuery(bookingQuery(lang, bookingId));
  useDocumentTitle(t('confirmation.title'));
  const frame = cx(containerClass, 'max-w-3xl pb-12');

  if (result.isPending) {
    return (
      <div className={frame} aria-busy="true">
        <Skeleton className="my-5 h-6 w-64" />
        <Skeleton className="mb-5 h-14 w-80" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }
  if (result.isError) {
    const missing = result.error instanceof ApiError && result.error.status === 404;
    return (
      <div className={frame}>
        {missing ? (
          <EmptyState
            icon="ticket"
            className="mt-8"
            title={t('confirmation.missing')}
            action={
              <Link to={`/${lang}/bookings`} className={buttonClass()}>
                {t('confirmation.tickets')}
              </Link>
            }
          />
        ) : (
          <QueryError className="my-8" onRetry={() => void result.refetch()} />
        )}
      </div>
    );
  }
  return <ConfirmationView booking={result.data} frame={frame} />;
}

function ConfirmationView({ booking, frame }: { booking: Booking; frame: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { user } = useAuth();
  const rule = useCancelRule(booking);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className={frame}>
      <BookingSteps current="ticket" />
      <VerifyBanner className="mb-4" />
      <div className="mb-5 flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-raised text-success">
          <Icon name="check" size={24} />
        </span>
        <div className="grid gap-1">
          <h1 ref={heading} tabIndex={-1} className="text-h1 outline-none">
            {t('confirmation.title')}
          </h1>
          <p className="text-muted">{t('confirmation.lead', { email: user?.email ?? '' })}</p>
        </div>
      </div>
      <TicketCard booking={booking} />
      <div className="mt-4 flex flex-wrap gap-3">
        <CalendarButton booking={booking} />
        <Link to={`/${lang}/bookings`} className={buttonClass({ variant: 'ghost' })}>
          {t('confirmation.tickets')}
        </Link>
      </div>
      {rule && (
        <p className="mt-3 flex items-start gap-2 text-small text-muted">
          <Icon name="info" size={16} className="mt-0.5 shrink-0" />
          <span>{rule}</span>
        </p>
      )}
      <GenresPrompt />
    </div>
  );
}

/**
 * "What do you like to watch?" once, after the first booking, while the customer has no favourite
 * genres (docs/01 A-02). Saving applies to recommendations at once (docs/05).
 */
function GenresPrompt() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const titleId = useId();
  const bookings = useQuery(bookingsQuery(lang));
  const genres = useQuery(genresQuery(lang));
  const [picked, setPicked] = useState<string[]>([]);
  const [state, setState] = useState<'asking' | 'saved' | 'skipped'>('asking');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state === 'saved') done.current?.focus();
  }, [state]);

  if (!user || !genres.data) return null;
  if (state === 'saved') {
    const names = genres.data
      .filter((g) => user.favouriteGenres.includes(g.slug))
      .map((g) => g.name);
    return (
      <div ref={done} tabIndex={-1} className="mt-6 outline-none">
        <Alert tone="success">{t('genres.saved', { genres: formatList(names, lang) })}</Alert>
      </div>
    );
  }
  const firstBooking = bookings.data?.length === 1;
  if (state === 'skipped' || !firstBooking || user.favouriteGenres.length > 0) return null;

  const save = () => {
    if (picked.length === 0) {
      setError(true);
      return;
    }
    setBusy(true);
    apiRequest(setFavouriteGenres, { body: { genres: picked }, language: lang })
      .then(
        (me) => {
          setUser(me);
          setState('saved');
          void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
        },
        () => {
          toast(t('auth.error.generic'), { tone: 'danger' });
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Card asChild className="mt-6 grid gap-3 p-5">
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className="font-body text-h3">
          {t('genres.title')}
        </h2>
        <p className="text-muted">{t('genres.lead')}</p>
        <div role="group" aria-labelledby={titleId} className="flex flex-wrap gap-2">
          {genres.data.map((genre) => {
            const on = picked.includes(genre.slug);
            return (
              <Chip
                key={genre.slug}
                pressed={on}
                onClick={() => {
                  setError(false);
                  setPicked(on ? picked.filter((g) => g !== genre.slug) : [...picked, genre.slug]);
                }}
              >
                {genre.name}
              </Chip>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="flex items-center gap-1.5 text-small text-danger">
            <Icon name="alert" size={16} />
            {t('genres.error')}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" loading={busy} onClick={save}>
            {t('genres.save')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setState('skipped');
              document.getElementById('main')?.focus();
              toast(t('genres.later'), { tone: 'info' });
            }}
          >
            {t('genres.skip')}
          </Button>
        </div>
      </section>
    </Card>
  );
}
