import {
  MAX_PEOPLE_PER_BOOKING,
  type Seat,
  type SeatMap as SeatMapData,
  type ShowtimeDetail,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { NotFoundPage } from '../../app/NotFoundPage';
import { Alert } from '../../components/Alert';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { ConfirmDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { IconButton } from '../../components/IconButton';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { useBottomBar } from '../../components/bottomBar';
import { formatPrice } from '../../lib/format';
import { isNotFound } from '../browse/notFound';
import { QueryError } from '../browse/QueryError';
import { versionLabels } from '../browse/versions';
import { BookingSteps } from './BookingSteps';
import { readSeatsHandoff } from './handoff';
import { useHold } from './hold';
import { HoldTimer } from './HoldTimer';
import { useLiveSeats, useReleaseOnClose } from './live';
import { currentCheckoutQuery, seatMapQuery, showtimeQuery } from './queries';
import { buildSeatGrid, clampSeatSize, fittedSeatSize, MAX_SEAT_PX, MIN_SEAT_PX } from './seatGrid';
import { SeatLegend } from './SeatLegend';
import { SeatMap } from './SeatMap';
import { seatNames, useSeatHold } from './useSeatHold';
import { showtimeWhen } from './when';
import { useElementWidth, usePinchZoom } from './zoom';

/** Seat map (docs/06 §9, docs/04): pick seats, held at once for 8 minutes. */
export function SeatsPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { id = '' } = useParams();
  const showtime = useQuery(showtimeQuery(lang, id));
  const map = useQuery(seatMapQuery(id));
  const hold = useQuery(currentCheckoutQuery(lang));
  const title = t('seats.title');
  useDocumentTitle(showtime.data ? `${title} · ${showtime.data.film.title}` : title);

  if ([showtime.error, map.error].some((error) => error && isNotFound(error))) {
    return <NotFoundPage />;
  }
  if (showtime.isError || map.isError) {
    return (
      <div className={containerClass}>
        <QueryError
          className="my-8"
          onRetry={() => {
            void showtime.refetch();
            void map.refetch();
          }}
        />
      </div>
    );
  }
  if (!showtime.data || !map.data || hold.isPending) return <SeatsLoading />;
  return <SeatsView key={id} showtime={showtime.data} map={map.data} />;
}

function SeatsView({ showtime, map }: { showtime: ShowtimeDetail; map: SeatMapData }) {
  const grid = useMemo(() => buildSeatGrid(map), [map]);
  return (
    <>
      <div className={containerClass}>
        <BookingSteps current="seats" />
        <SeatsHeader showtime={showtime} />
      </div>
      {showtime.salesOpen ? (
        <SeatPicker showtime={showtime} grid={grid} />
      ) : (
        <div className={containerClass}>
          <SalesClosed showtime={showtime} />
        </div>
      )}
    </>
  );
}

function SeatsHeader({ showtime }: { showtime: ShowtimeDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const version = versionLabels(showtime, t);
  return (
    <div className="grid gap-1">
      <Link
        to={`/${lang}/films/${showtime.film.slug}`}
        className="group inline-flex min-h-11 items-center gap-2 justify-self-start text-text no-underline"
      >
        <Icon name="arrow-start" size={20} />
        <span className="group-hover:underline">{t('seats.back')}</span>
      </Link>
      <h1 className="text-h2">{showtime.film.title}</h1>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-muted">
        <span>{showtime.cinema.name}</span>
        <span aria-hidden="true">·</span>
        <span>{showtime.screen.name}</span>
        <span aria-hidden="true">·</span>
        <span className="num">{showtimeWhen(showtime.startsAt, lang)}</span>
        <Badge variant="solid">{showtime.format}</Badge>
        <Badge title={version.long}>{version.short}</Badge>
      </p>
    </div>
  );
}

function SalesClosed({ showtime }: { showtime: ShowtimeDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const cancelled = showtime.status === 'cancelled';
  return (
    <Alert
      tone="warning"
      className="my-8"
      title={t(cancelled ? 'seats.cancelledTitle' : 'seats.closedTitle')}
      action={
        <Button asChild size="sm" variant="secondary">
          <Link to={`/${lang}/films/${showtime.film.slug}`}>{t('seats.otherShowtimes')}</Link>
        </Button>
      }
    >
      {t('seats.closedBody')}
    </Alert>
  );
}

function SeatPicker({
  showtime,
  grid,
}: {
  showtime: ShowtimeDetail;
  grid: ReturnType<typeof buildSeatGrid>;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const partyLabel = useId();
  const { deadline } = useHold();
  const hold = useSeatHold(showtime, grid);
  useLiveSeats(showtime.id);
  useReleaseOnClose(showtime.id);

  const [party, setParty] = useState(2);
  const wrapper = useRef<HTMLDivElement>(null);
  const mapElement = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapper);
  const [zoom, setZoom] = useState<number | null>(null);
  const seatSize = zoom ?? (width === null ? 24 : fittedSeatSize(grid, width));
  usePinchZoom(wrapper, seatSize, setZoom);
  const bar = useRef<HTMLDivElement>(null);
  useBottomBar(bar);

  const mine = grid.seats.filter((seat) => hold.statusOf(seat) === 'mine');
  const prices = new Map(showtime.prices.map((price) => [price.seatType, price.priceTnd]));
  // What the bar shows while answers arrive; the server works out the real total at payment.
  const total = mine.reduce((sum, seat) => sum + (prices.get(seat.type) ?? 0), 0);
  const people = mine.reduce((sum, seat) => sum + seat.capacity, 0);

  const showSeat = (first: Seat | undefined) => {
    if (!first) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mapElement.current?.querySelector(`[data-seat="${first.id}"]`)?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  const pickBest = () => {
    showSeat(hold.pickBest(party)?.[0]);
  };

  // Seats chosen in the assistant: held on arrival, once per history entry, then forgotten so a
  // reload or "back" doesn't hold them again.
  const location = useLocation();
  const handled = useRef<string | null>(null);
  const takeHandoff = useEffectEvent(() => {
    const seatIds = readSeatsHandoff(location.state);
    if (!seatIds || handled.current === location.key) return;
    handled.current = location.key;
    showSeat(hold.pickSeats(seatIds)[0]);
    void navigate(location.pathname, { replace: true, state: null });
  });
  useEffect(() => {
    takeHandoff();
  }, [location.key]);

  const goToCheckout = async () => {
    await hold.settled();
    const current = queryClient.getQueryData(currentCheckoutQuery(lang).queryKey);
    if (current?.showtime.id !== showtime.id) {
      toast(t('seats.need'), { tone: 'info' });
      return;
    }
    await navigate(`/${lang}/checkout/${current.id}`);
  };

  const replace = hold.replace;

  return (
    <>
      <div className={containerClass}>
        <div className="mt-4 mb-2 flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2.5">
            <span id={partyLabel} className="text-small text-muted">
              {t('seats.party')}
            </span>
            <div
              role="group"
              aria-labelledby={partyLabel}
              className="inline-flex items-center rounded-control border border-border-strong"
            >
              <IconButton
                icon="minus"
                label={t('seats.fewer')}
                disabled={party <= 1}
                onClick={() => {
                  setParty((value) => value - 1);
                }}
              />
              <output aria-live="polite" className="num min-w-7 text-center font-semibold">
                {party}
              </output>
              <IconButton
                icon="plus"
                label={t('seats.more')}
                disabled={party >= MAX_PEOPLE_PER_BOOKING}
                onClick={() => {
                  setParty((value) => value + 1);
                }}
              />
            </div>
          </div>
          <Button variant="secondary" onClick={pickBest}>
            <Icon name="spark" size={18} />
            {t('seats.best')}
          </Button>
          <div className="ms-auto flex gap-1.5">
            <IconButton
              variant="bordered"
              icon="zoom-out"
              label={t('seats.zoomOut')}
              disabled={seatSize <= MIN_SEAT_PX}
              onClick={() => {
                setZoom(clampSeatSize(seatSize - 4));
              }}
            />
            <IconButton
              variant="bordered"
              icon="zoom-in"
              label={t('seats.zoomIn')}
              disabled={seatSize >= MAX_SEAT_PX}
              onClick={() => {
                setZoom(clampSeatSize(seatSize + 4));
              }}
            />
          </div>
        </div>
        <p className="flex items-center gap-2 text-small text-muted">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
          {t('seats.live')}
        </p>
        <div
          ref={wrapper}
          className="-mx-4 touch-pan-x touch-pan-y overflow-auto px-4 pt-3 pb-5 [scrollbar-width:thin] sm:mx-0 sm:px-0"
        >
          <SeatMap
            ref={mapElement}
            grid={grid}
            prices={showtime.prices}
            seatSize={seatSize}
            statusOf={hold.statusOf}
            onToggle={hold.toggle}
            lost={hold.lost}
          />
        </div>
        <SeatLegend />
      </div>

      <div
        ref={bar}
        className="sticky bottom-0 z-10 mt-6 border-t border-border bg-surface-raised shadow-[0_-10px_28px_rgb(0_0_0/0.28)]"
      >
        <div
          className={cx(
            containerClass,
            'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 py-3 md:grid-cols-[auto_minmax(0,1fr)_auto_auto]',
          )}
        >
          <HoldTimer deadline={mine.length > 0 ? deadline : null} />
          <div className="grid min-w-0">
            <span className="text-caption text-muted">
              {mine.length > 0
                ? `${t('seats.count', { count: mine.length })} · ${t('seats.people', { count: people })}`
                : t('seats.pick')}
            </span>
            <span data-testid="held-seats" className="truncate font-semibold">
              {mine.length > 0 ? seatNames(mine) : '—'}
            </span>
          </div>
          <div className="grid">
            <span className="text-caption text-muted">{t('seats.total')}</span>
            <strong className="num text-h3">{formatPrice(total, lang)}</strong>
          </div>
          <Button
            variant="primary"
            className="justify-self-end"
            onClick={() => void goToCheckout()}
          >
            {t('seats.continue')}
            <Icon name="chevron-end" size={16} />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={replace !== null}
        onOpenChange={(open) => {
          if (!open) hold.closeReplace();
        }}
        icon="alert"
        tone="warning"
        title={t('hold.replaceTitle')}
        description={
          replace
            ? t('hold.replaceBody', {
                seats: seatNames(replace.held.seats),
                film: replace.held.showtime.film.title,
                time: showtimeWhen(replace.held.showtime.startsAt, lang),
              })
            : ''
        }
        cancelLabel={t('hold.keep')}
        onCancel={hold.closeReplace}
        confirmLabel={t('hold.release')}
        onConfirm={() => {
          replace?.confirm();
          hold.closeReplace();
        }}
      />
    </>
  );
}

function SeatsLoading() {
  return (
    <div className={containerClass} aria-busy="true">
      <Skeleton className="my-5 h-6 w-72" />
      <Skeleton className="h-9 w-2/3 max-w-md" />
      <Skeleton className="mt-2 h-5 w-1/2 max-w-sm" />
      <Skeleton className="mt-6 h-11 w-80 max-w-full" />
      <Skeleton className="mx-auto mt-6 aspect-[16/9] w-full max-w-3xl" />
    </div>
  );
}
