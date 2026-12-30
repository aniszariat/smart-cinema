import {
  adminBookingStatusSchema,
  idSchema,
  isoDateSchema,
  type AdminBookingListQuery,
  type AdminBookingSummary,
} from '@smart-cinema/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { RemovableChip } from '../../../components/Chip';
import { cx } from '../../../components/cx';
import { SelectField, TextField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { formatNumber, formatPrice } from '../../../lib/format';
import { formatDayTime } from '../format';
import { useAdminT } from '../i18n';
import { useAdminScope } from '../scope';
import { Loaded } from '../shell/Loaded';
import { AdminPage } from '../shell/AdminPage';
import { Pagination } from '../shell/Pagination';
import {
  cellClass,
  headCellClass,
  numberCellClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';
import { adminShowtimeQuery } from '../showtimes/queries';
import { BookingDetail } from './BookingDetail';
import { BookingState } from './BookingState';
import { adminBookingsQuery } from './queries';
import { searchFilter } from './search';

const STATUSES = adminBookingStatusSchema.options;

/** The detail sits beside the results from this width, under them below it. */
const SIDE_BY_SIDE = '(min-width: 80rem)';

/**
 * AD-07: bookings found by reference, customer email or showtime, one at a time in a detail panel
 * where staff cancel with a refund. The search, filters, page and chosen booking stay in the
 * address, so the showtime page and the feedback inbox can link here.
 */
export function BookingsPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId, isSuper } = useAdminScope();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const date = isoDateSchema.safeParse(params.get('date')).data;
  const status = adminBookingStatusSchema.safeParse(params.get('status')).data;
  const showtimeId = idSchema.safeParse(params.get('showtime')).data;
  const picked = idSchema.safeParse(params.get('booking')).data;
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const query: AdminBookingListQuery = {
    page,
    ...searchFilter(q),
    ...(date ? { date } : {}),
    ...(status ? { status } : {}),
    ...(showtimeId ? { showtimeId } : {}),
    ...(cinemaId ? { cinemaId } : {}),
  };
  const bookings = useQuery({
    ...adminBookingsQuery(lang, query),
    placeholderData: keepPreviousData,
  });
  const selectedId = picked ?? bookings.data?.items[0]?.id;

  /**
   * Changes the address: a new search or filter goes back to the first page, and anything but
   * picking a booking shows the first result.
   */
  const update = (changes: Record<string, string | undefined>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        if (!('booking' in changes)) {
          next.delete('booking');
          if (!('page' in changes)) next.delete('page');
        }
        return next;
      },
      { replace: true },
    );
  };

  // The search follows typing, a moment after the last key.
  const [typed, setTyped] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const detail = useRef<HTMLElement>(null);
  const pick = (id: string) => {
    update({ booking: id });
    // Under the results, the detail would open out of sight.
    if (!window.matchMedia(SIDE_BY_SIDE).matches) {
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start' }));
    }
  };

  const filtered = q !== '' || date !== undefined || status !== undefined;
  const clear = () => {
    setTyped('');
    update({ q: undefined, date: undefined, status: undefined });
  };

  return (
    <AdminPage title={t('nav.bookings')} lead={t('bookings.lead')}>
      <div className="grid gap-3">
        <div role="search" className="flex flex-wrap items-start gap-4">
          <TextField
            type="search"
            label={t('bookings.search')}
            placeholder={t('bookings.searchPlaceholder')}
            hint={t('bookings.searchHint')}
            start={<Icon name="search" />}
            value={typed}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setTyped(value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => {
                update({ q: value.trim() || undefined });
              }, 250);
            }}
            className="w-full min-w-0 sm:w-auto sm:flex-[2_1_18rem]"
          />
          <TextField
            type="date"
            label={t('bookings.date')}
            value={date ?? ''}
            onChange={(event) => {
              update({ date: event.currentTarget.value || undefined });
            }}
            className="w-full sm:w-48"
          />
          <SelectField
            label={t('bookings.status')}
            value={status ?? ''}
            onChange={(event) => {
              update({ status: event.currentTarget.value || undefined });
            }}
            className="w-full sm:w-48"
          >
            <option value="">{t('bookings.statusAll')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`bookings.state.${s}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {showtimeId && (
          <ShowtimeFilter
            id={showtimeId}
            onRemove={() => {
              update({ showtime: undefined });
            }}
          />
        )}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-label={t('bookings.results')}
          className={cx(
            'min-w-0 rounded-card border border-border bg-surface',
            !bookings.data && 'p-5',
          )}
        >
          <Loaded query={bookings}>
            {(data) => (
              <>
                <BookingTable
                  bookings={data.items}
                  selectedId={selectedId}
                  showCinema={isSuper && cinemaId === undefined}
                  onPick={pick}
                  empty={
                    filtered ? (
                      <>
                        {t('bookings.none')}{' '}
                        <button
                          type="button"
                          className="font-medium text-text underline underline-offset-4"
                          onClick={clear}
                        >
                          {t('bookings.clear')}
                        </button>
                      </>
                    ) : undefined
                  }
                />
                <Pagination
                  page={data.page}
                  pageSize={data.pageSize}
                  total={data.total}
                  label="bookings.range"
                  onPage={(next) => {
                    update({ page: String(next) });
                  }}
                />
              </>
            )}
          </Loaded>
        </section>
        {selectedId && <BookingDetail ref={detail} id={selectedId} />}
      </div>
    </AdminPage>
  );
}

/** The showtime the list is narrowed to, from the showtime page's "See its bookings". */
function ShowtimeFilter({ id, onRemove }: { id: string; onRemove: () => void }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const showtime = useQuery(adminShowtimeQuery(id, lang)).data;
  const name = showtime
    ? [
        showtime.film.title,
        showtime.screen.name,
        formatDayTime(showtime.startsAt, lang, true),
      ].join(' · ')
    : t('bookings.thisShowtime');
  return (
    <div className="flex flex-wrap items-center gap-2 text-small text-muted">
      <span>{t('bookings.forShowtime')}</span>
      <RemovableChip name={name} onRemove={onRemove}>
        {name}
      </RemovableChip>
    </div>
  );
}

function BookingTable({
  bookings,
  selectedId,
  showCinema,
  onPick,
  empty,
}: {
  bookings: readonly AdminBookingSummary[];
  selectedId: string | undefined;
  showCinema: boolean;
  onPick: (id: string) => void;
  empty: ReactNode | undefined;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const columns = ['reference', 'customer', 'showtime', 'people', 'total', 'status'] as const;
  const figures = new Set<string>(['people', 'total']);
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-180')}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className={figures.has(column) ? numberHeadClass : headCellClass}
              >
                {t(`bookings.col.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bookings.length === 0 && (
            <tr>
              <td colSpan={columns.length} className={cx(cellClass, 'py-8 text-center text-muted')}>
                {empty ?? t('bookings.empty')}
              </td>
            </tr>
          )}
          {bookings.map((booking) => {
            const selected = booking.id === selectedId;
            const where = [
              ...(showCinema ? [booking.cinema.name] : []),
              booking.screen.name,
              formatDayTime(booking.startsAt, lang),
            ].join(' · ');
            return (
              <tr
                key={booking.id}
                className={cx('transition-colors hover:bg-hover', selected && 'bg-hover')}
              >
                <th scope="row" className={cx(cellClass, 'relative')}>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 start-0 w-0.5 bg-brand"
                    />
                  )}
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onPick(booking.id);
                    }}
                    className="cursor-pointer rounded-control font-semibold whitespace-nowrap tabular-nums underline decoration-border-strong underline-offset-4 outline-offset-4 hover:decoration-current"
                  >
                    <bdi>{booking.reference}</bdi>
                  </button>
                </th>
                <td className={cellClass}>
                  <span className="grid gap-0.5">
                    <span>{booking.customer.name}</span>
                    <span className="text-caption text-muted">
                      <bdi>{booking.customer.email}</bdi>
                    </span>
                  </span>
                </td>
                <td className={cellClass}>
                  <span className="grid gap-0.5">
                    <span>{booking.film.title}</span>
                    <span className="text-caption text-muted tabular-nums">{where}</span>
                  </span>
                </td>
                <td className={numberCellClass}>{formatNumber(booking.peopleCount, lang)}</td>
                <td className={cx(numberCellClass, 'whitespace-nowrap')}>
                  {formatPrice(booking.totalTnd, lang)}
                </td>
                <td className={cellClass}>
                  <BookingState status={booking.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
