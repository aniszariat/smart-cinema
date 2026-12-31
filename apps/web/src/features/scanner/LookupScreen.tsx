import {
  checkInBooking,
  lookupBooking,
  type LookupOutcome,
  type ScanResult,
} from '@smart-cinema/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';

import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { buttonBase } from '../../components/buttonClass';
import { cardClass } from '../../components/Card';
import { cx } from '../../components/cx';
import { FieldError } from '../../components/Field';
import { Icon, type IconName } from '../../components/Icon';
import { IconButton } from '../../components/IconButton';
import { Spinner } from '../../components/Spinner';
import { ApiError, apiRequest } from '../../lib/api';
import { useMinute } from '../admin/showtimes/clock';
import { useScannerT } from './i18n';
import {
  cleanReference,
  lookupStatus,
  normalizeReference,
  seatLines,
  whenLabel,
  type Tone,
  type Words,
} from './words';

const STATUS: Record<Tone, { ink: string; icon: IconName }> = {
  valid: { ink: 'text-success', icon: 'check' },
  used: { ink: 'text-warning', icon: 'alert' },
  refused: { ink: 'text-danger', icon: 'x-circle' },
};

const ACTION: Record<Tone, string> = {
  valid: 'bg-scan-valid',
  used: 'bg-scan-used',
  refused: 'bg-scan-refused',
};

type Problem = 'format' | 'notFound' | 'error';

/**
 * A booking by its reference, for a ticket that won't scan (docs/01 D-03; the approved D3 lookup):
 * what checking it in now would give, then "Check in 2 people", or "See why" with the result
 * screen it would show.
 */
export function LookupScreen({
  place,
  cinema,
  onBack,
  onCheckedIn,
  onWhy,
}: {
  /** The header's line: the cinema, or "All cinemas". */
  place: string;
  /** The staff member's cinema, named when a reference isn't found; none for a super admin. */
  cinema: string | null;
  onBack: () => void;
  onCheckedIn: (result: ScanResult) => void;
  onWhy: (result: ScanResult) => void;
}) {
  const { t } = useScannerT();
  const locale = useLocale();
  const words: Words = { t, locale, now: new Date(useMinute()) };
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const titleId = useId();

  const find = useMutation({
    mutationFn: (reference: string) =>
      apiRequest(lookupBooking, { query: { reference }, language: locale }),
    onError: (error) => {
      setProblem(error instanceof ApiError && error.code === 'NOT_FOUND' ? 'notFound' : 'error');
    },
  });
  const checkIn = useMutation({
    mutationFn: (id: string) => apiRequest(checkInBooking, { params: { id }, language: locale }),
    onSuccess: onCheckedIn,
  });

  // The keyboard opens with the screen: the reference is all there is to type.
  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reference = normalizeReference(typed);
    checkIn.reset();
    if (!reference) {
      find.reset();
      setProblem('format');
      input.current?.focus();
      return;
    }
    setTyped(reference);
    setProblem(null);
    find.mutate(reference);
  };

  const message =
    problem === 'format'
      ? t('lookup.format')
      : problem === 'notFound'
        ? cinema
          ? t('lookup.notFound', { reference: find.variables, cinema })
          : t('lookup.notFoundAll', { reference: find.variables })
        : problem === 'error'
          ? t('lookup.error')
          : null;
  const outcome = problem ? undefined : find.data;

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text">
      <header className="flex items-center gap-2 border-b border-border px-2 py-3">
        <IconButton icon="chevron-start" label={t('lookup.back')} onClick={onBack} iconSize={22} />
        <div className="min-w-0">
          <h1 className="text-h3">{t('lookup.title')}</h1>
          <p className="truncate text-caption text-muted">{place}</p>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-md content-start gap-5 px-4 py-6">
        <form onSubmit={submit} noValidate className="grid gap-3">
          <label htmlFor={inputId} className="text-small text-muted">
            {t('lookup.label')}
          </label>
          <input
            ref={input}
            id={inputId}
            value={typed}
            onChange={(event) => {
              setTyped(cleanReference(event.target.value));
              setProblem(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={9}
            dir="ltr"
            aria-invalid={problem === 'format' || problem === 'notFound' || undefined}
            aria-describedby={message ? errorId : undefined}
            className="h-15 w-full rounded-card border border-border-strong bg-surface px-4 font-heading text-[1.75rem] font-semibold tracking-[0.08em] text-text aria-invalid:border-danger"
          />
          {message && (
            <div role="alert">
              <FieldError id={errorId}>{message}</FieldError>
            </div>
          )}
          <Button type="submit" size="lg" block loading={find.isPending}>
            {t('lookup.find')}
          </Button>
        </form>

        {outcome && (
          <Found
            outcome={outcome}
            words={words}
            titleId={titleId}
            checking={checkIn.isPending}
            failed={checkIn.isError}
            onCheckIn={(id) => {
              checkIn.mutate(id);
            }}
            onWhy={onWhy}
          />
        )}
      </div>
    </div>
  );
}

function Found({
  outcome,
  words,
  titleId,
  checking,
  failed,
  onCheckIn,
  onWhy,
}: {
  outcome: LookupOutcome;
  words: Words;
  titleId: string;
  checking: boolean;
  failed: boolean;
  onCheckIn: (id: string) => void;
  onWhy: (result: ScanResult) => void;
}) {
  const { t } = words;
  const { booking } = outcome;
  const status = lookupStatus(outcome, words);
  const style = STATUS[status.tone];
  const rows: [string, string[]][] = [
    [t('row.screen'), [booking.screen.name]],
    [t('row.time'), [whenLabel(booking.startsAt, words)]],
    [t('row.seats'), seatLines(booking.seats, words)],
    [t('row.people'), [String(booking.peopleCount)]],
  ];
  return (
    <section aria-labelledby={titleId} className={cx(cardClass, 'grid gap-3.5 p-4')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id={titleId}
          className="text-[1.375rem] leading-[calc(1.75rem*var(--lh))] font-semibold"
        >
          {booking.film.title}
        </h2>
        <span dir="ltr" className="shrink-0 text-small text-muted">
          {booking.reference}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {rows.map(([label, lines]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="num font-semibold">
              {lines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </dd>
          </div>
        ))}
        <dt className="text-muted">{t('lookup.status')}</dt>
        <dd className={cx('flex items-start gap-1.5 font-semibold', style.ink)}>
          <Icon name={style.icon} size={18} className="mt-0.5" />
          {status.text}
        </dd>
      </dl>
      {/* Coloured like the result it leads to; white text on all three (docs/06 §3). */}
      <button
        type="button"
        disabled={checking}
        aria-busy={checking || undefined}
        className={cx(
          buttonBase,
          'min-h-14 w-full border-transparent px-6 text-[1.0625rem] font-semibold text-white hover:opacity-90',
          ACTION[status.tone],
        )}
        onClick={() => {
          if (outcome.result === 'ready') onCheckIn(booking.id);
          else onWhy(outcome);
        }}
      >
        {checking && <Spinner />}
        {outcome.result === 'ready'
          ? t('lookup.checkIn', { count: booking.peopleCount })
          : t('lookup.why')}
      </button>
      {failed && (
        <div role="alert">
          <FieldError>{t('lookup.error')}</FieldError>
        </div>
      )}
    </section>
  );
}
