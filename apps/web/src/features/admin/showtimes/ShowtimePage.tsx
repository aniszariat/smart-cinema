import {
  cancelShowtime,
  seatUnavailableDetailsSchema,
  setBlockedSeats,
  tunisToday,
  type AdminSeat,
  type AdminShowtimeDetail,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { buttonClass } from '../../../components/buttonClass';
import { cx } from '../../../components/cx';
import { ConfirmDialog } from '../../../components/Dialog';
import { Icon } from '../../../components/Icon';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { formatDay, formatNumber, formatTime } from '../../../lib/format';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { SeatLegend, type LegendKey } from '../../booking/SeatLegend';
import { SeatMap } from '../../booking/SeatMap';
import { buildSeatGrid, fittedSeatSize } from '../../booking/seatGrid';
import { useElementWidth } from '../../booking/zoom';
import { isNotFound } from '../../browse/notFound';
import { versionLabels } from '../../browse/versions';
import { StatCard } from '../charts/StatCard';
import { formatLongDate } from '../format';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { useAdminScope } from '../scope';
import { AdminNotice } from '../shell/AdminNotice';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { useMinute } from './clock';
import { useLiveShowtime } from './live';
import { adminShowtimeQuery, refreshShowtimes } from './queries';

const NO_SEATS_LOST: ReadonlySet<string> = new Set();
const LEGEND: readonly LegendKey[] = ['available', 'booked', 'held', 'blocked', 'couple'];

/** One showtime (docs/01 AD-06): its figures, its seats live, blocking seats and cancelling it. */
export function ShowtimePage() {
  const { showtimeId = '' } = useParams();
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const showtime = useQuery(adminShowtimeQuery(showtimeId, lang));
  useLiveShowtime(showtimeId, lang);

  if (isNotFound(showtime.error)) {
    return (
      <AdminNotice
        icon="calendar"
        title={t('showtime.notFound')}
        action={
          <Link to={path('showtimes')} className={buttonClass({ variant: 'secondary' })}>
            {t('showtime.toPlanner')}
          </Link>
        }
      >
        {t('showtime.notFoundBody')}
      </AdminNotice>
    );
  }
  if (!showtime.data) {
    return (
      <AdminPage title={t('nav.showtimes')}>
        <Loaded query={showtime}>{() => null}</Loaded>
      </AdminPage>
    );
  }
  return <ShowtimeView showtime={showtime.data} />;
}

function ShowtimeView({ showtime }: { showtime: AdminShowtimeDetail }) {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const lang = useLocale();
  const path = useAdminPath();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { isSuper } = useAdminScope();
  const now = useMinute();
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const date = tunisToday(new Date(showtime.startsAt));
  const start = formatTime(showtime.startsAt, lang);
  const end = formatTime(showtime.endsAt, lang);
  const version = versionLabels(showtime, siteT);
  const cancelled = showtime.status === 'cancelled';
  const state = cancelled
    ? 'cancelled'
    : Date.parse(showtime.startsAt) > now
      ? 'onSale'
      : Date.parse(showtime.endsAt) > now
        ? 'playing'
        : 'over';
  const key = adminShowtimeQuery(showtime.id, lang).queryKey;

  const cancel = async () => {
    setCancelling(true);
    try {
      const saved = await apiRequest(cancelShowtime, {
        params: { id: showtime.id },
        language: lang,
      });
      queryClient.setQueryData(key, saved);
      await refreshShowtimes(queryClient);
      toast(t('showtime.cancelledToast', { count: saved.refundedBookings }), { tone: 'success' });
    } catch (error) {
      toast(
        error instanceof ApiError && error.code === 'CANCELLATION_CLOSED'
          ? t('showtime.cancelClosed')
          : t(failure(error, {}), { ns: 'translation' }),
        { tone: 'danger' },
      );
      await queryClient.invalidateQueries({ queryKey: key });
    } finally {
      setCancelling(false);
    }
  };

  const lead = [
    ...(isSuper ? [showtime.cinema.name] : []),
    showtime.screen.name,
    formatLongDate(date, lang),
    `${start}–${end}`,
    showtime.format,
    version.short,
    t('showtime.layoutVersion', { version: showtime.layoutVersion }),
  ].join(' · ');

  return (
    <AdminPage
      title={showtime.film.title}
      breadcrumb={[
        { label: t('nav.showtimes'), to: path(`showtimes?date=${date}`) },
        {
          label: t('showtime.crumb', {
            title: showtime.film.title,
            day: formatDay(date, lang, { day: 'numeric', month: 'short' }),
            time: start,
          }),
        },
      ]}
      lead={
        <>
          <StatusChip state={state} />
          <span className="tabular-nums">{lead}</span>
        </>
      }
      actions={
        <>
          <Link
            to={path(`bookings?showtime=${showtime.id}`)}
            className={buttonClass({ variant: 'secondary' })}
          >
            {t('showtime.bookings')}
          </Link>
          {showtime.canCancel && (
            <Button
              variant="danger"
              loading={cancelling}
              onClick={() => {
                setConfirming(true);
              }}
            >
              {t('showtime.cancel')}
            </Button>
          )}
        </>
      }
    >
      {cancelled && (
        <Alert tone="success" role="status">
          {[
            showtime.cancelledAt &&
              t(showtime.cancelledBy ? 'showtime.cancelledOnBy' : 'showtime.cancelledOn', {
                day: formatDay(tunisToday(new Date(showtime.cancelledAt)), lang, {
                  day: 'numeric',
                  month: 'short',
                }),
                time: formatTime(showtime.cancelledAt, lang),
                name: showtime.cancelledBy,
              }),
            showtime.refundedBookings
              ? t('showtime.refunded', { count: showtime.refundedBookings })
              : t('showtime.noRefunds'),
            t('showtime.crossedOut'),
          ]
            .filter(Boolean)
            .join(' ')}
        </Alert>
      )}
      <dl aria-label={t('showtime.figures')} className="flex flex-wrap gap-4">
        <StatCard
          size="md"
          label={t('showtime.booked')}
          value={formatNumber(showtime.bookedPeople, lang)}
          unit={t('showtime.ofPeople', { count: showtime.capacity })}
        />
        <StatCard
          size="md"
          label={t('showtime.held')}
          value={formatNumber(showtime.heldPeople, lang)}
          unit={t('showtime.peopleUnit', { count: showtime.heldPeople })}
        />
        <StatCard
          size="md"
          label={t('showtime.blocked')}
          value={formatNumber(showtime.blockedSeats, lang)}
          unit={t('showtime.seatsUnit', { count: showtime.blockedSeats })}
        />
        <StatCard
          size="md"
          label={t('showtime.revenue')}
          value={formatNumber(showtime.revenueTnd, lang)}
          unit={t('unit.tnd')}
        />
      </dl>
      <SeatsPanel showtime={showtime} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('showtime.cancelTitle', {
          title: showtime.film.title,
          day: formatDay(date, lang, { weekday: 'long', day: 'numeric', month: 'long' }),
          time: start,
        })}
        description={
          <>
            <span className="block">
              {showtime.bookings
                ? t('showtime.cancelBookings', {
                    count: showtime.bookings,
                    people: t('showtime.people', { count: showtime.bookedPeople }),
                  })
                : t('showtime.cancelNoBookings')}
            </span>
            <span className="mt-2 block">{t('showtime.cancelFinal')}</span>
          </>
        }
        destructive
        confirmLabel={
          showtime.bookings
            ? t('showtime.cancelRefund', { count: showtime.bookings })
            : t('showtime.cancel')
        }
        cancelLabel={t('showtime.keep')}
        onConfirm={() => {
          void cancel();
        }}
      />
    </AdminPage>
  );
}

function StatusChip({ state }: { state: 'cancelled' | 'onSale' | 'playing' | 'over' }) {
  const { t } = useAdminT();
  return (
    <span
      className={cx(
        'me-3 inline-flex h-6 items-center rounded-full border px-2.5 align-middle text-caption font-semibold',
        state === 'cancelled' && 'border-danger text-danger',
        state === 'onSale' && 'border-success text-success',
        (state === 'playing' || state === 'over') && 'border-border-strong text-text',
      )}
    >
      {t(`showtime.state.${state}`)}
    </span>
  );
}

/** The seats, live; blocking frees or blocks one seat a click, saved at once. */
function SeatsPanel({ showtime }: { showtime: AdminShowtimeDetail }) {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const alert = useFormAlert();
  const wrapper = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapper);
  const [blocking, setBlocking] = useState(false);
  const [busy, setBusy] = useState(false);
  const canBlock = showtime.canBlockSeats && blocking;

  const seats = showtime.seatMap.seats;
  const byId = new Map(seats.map((seat) => [seat.id, seat]));
  const grid = buildSeatGrid({
    showtimeId: showtime.id,
    rows: showtime.seatMap.rows,
    columns: showtime.seatMap.columns,
    seats,
  });

  const toggle = async (seat: AdminSeat) => {
    if (!canBlock || busy || (seat.status !== 'available' && seat.status !== 'blocked')) return;
    const blocked = seats.filter((s) => s.status === 'blocked').map((s) => s.id);
    const seatIds =
      seat.status === 'blocked' ? blocked.filter((id) => id !== seat.id) : [...blocked, seat.id];
    alert.clear();
    setBusy(true);
    try {
      const saved = await apiRequest(setBlockedSeats, {
        params: { id: showtime.id },
        body: { seatIds },
        language: lang,
      });
      queryClient.setQueryData(adminShowtimeQuery(showtime.id, lang).queryKey, saved);
    } catch (error) {
      const taken =
        error instanceof ApiError && error.code === 'SEAT_UNAVAILABLE'
          ? (seatUnavailableDetailsSchema.safeParse(error.details).data?.seatIds ?? [])
          : [];
      alert.show(
        error instanceof ApiError && error.code === 'SEAT_UNAVAILABLE'
          ? t('showtime.seatTaken', {
              seats: taken
                .map((id) => byId.get(id))
                .map((s) => (s ? `${s.row}${String(s.number)}` : ''))
                .join(', '),
            })
          : error instanceof ApiError && error.code === 'SALES_CLOSED'
            ? t('showtime.blockClosed')
            : t(failure(error, {}), { ns: 'translation' }),
      );
      await queryClient.invalidateQueries({
        queryKey: adminShowtimeQuery(showtime.id, lang).queryKey,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={t('showtime.seats')}
      note={t('showtime.seatsNote')}
      action={
        showtime.canBlockSeats && (
          <Button
            aria-pressed={blocking}
            className={cx(blocking && 'bg-hover')}
            onClick={() => {
              setBlocking(!blocking);
              alert.clear();
            }}
          >
            <Icon name="close" size={18} />
            {t(blocking ? 'showtime.blocking' : 'showtime.block')}
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        {canBlock && (
          <p
            role="status"
            className="rounded-lg border border-dashed border-border-strong px-3.5 py-3 text-small"
          >
            {t('showtime.blockingNote')}
          </p>
        )}
        {alert.node}
        <div ref={wrapper} className="overflow-auto pt-2 pb-3 [scrollbar-width:thin]">
          <SeatMap
            grid={grid}
            seatSize={width === null ? 24 : Math.min(32, fittedSeatSize(grid, width))}
            statusOf={(seat) => byId.get(seat.id)?.status ?? 'available'}
            canPick={(status) => canBlock && (status === 'available' || status === 'blocked')}
            seatLabel={(seat, status) =>
              t('showtime.seatLabel', {
                row: seat.row,
                number: seat.number,
                type: siteT(`seats.type.${seat.type}`),
                status: t(`showtime.seatStatus.${status}`),
              })
            }
            onToggle={(seat) => {
              const current = byId.get(seat.id);
              if (current) void toggle(current);
            }}
            lost={NO_SEATS_LOST}
          />
        </div>
        <div className="border-t border-border pt-3">
          <SeatLegend only={LEGEND} labelOf={(item) => t(`showtime.legend.${item}`)} />
        </div>
        {canBlock && (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                setBlocking(false);
              }}
            >
              {t('showtime.done')}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
