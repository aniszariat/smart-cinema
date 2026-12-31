/**
 * Holding and releasing seats from the seat map (docs/04 §5–§6). A click shows at once; the requests
 * then go one at a time, in click order, and each one creates or adds to the hold as it stands when
 * the request starts. The answer confirms the click or undoes it with a message.
 */
import {
  addCheckoutSeats,
  createCheckout,
  MAX_PEOPLE_PER_BOOKING,
  peopleCount,
  releaseCheckout,
  removeCheckoutSeat,
  type Checkout,
  type Seat,
  type SeatMapStatus,
  type ShowtimeDetail,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { useLocale } from '../../app/language';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { bestGroup, planHoldChange } from './bestSeats';
import { useHold, useHoldEvents } from './hold';
import { currentCheckoutQuery, seatMapQuery, showtimeQuery, storeCheckout } from './queries';
import type { SeatGrid } from './seatGrid';

type PendingChange = 'add' | 'remove';

/** A hold on another showtime that must be released first (S-07). */
export interface ReplaceRequest {
  held: Checkout;
  confirm: () => void;
}

const seatIdsDetails = z.object({ seatIds: z.array(z.string()).min(1) });

/** Seat names such as "F7, F8", kept left to right inside right-to-left sentences. */
export function seatNames(seats: readonly Pick<Seat, 'row' | 'number'>[]): string {
  return `\u2068${seats.map((seat) => `${seat.row}${String(seat.number)}`).join(', ')}\u2069`;
}

export function useSeatHold(showtime: ShowtimeDetail, grid: SeatGrid) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { expire } = useHoldEvents();
  const { checkout } = useHold();

  const [pending, setPending] = useState<ReadonlyMap<string, PendingChange>>(() => new Map());
  const [replace, setReplace] = useState<ReplaceRequest | null>(null);
  /** Seats someone else took just before the visitor: they flash once. */
  const [lost, setLost] = useState<ReadonlySet<string>>(() => new Set());
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** Between "Release and continue" and the new hold: further clicks join the new hold. */
  const replacing = useRef(false);

  const own = useMemo(
    () =>
      new Set(
        checkout?.showtime.id === showtime.id ? checkout.seats.map((seat) => seat.id) : undefined,
      ),
    [checkout, showtime.id],
  );

  /** What a seat shows: the visitor's pending click first, then their hold, then the live map. */
  const statusOf = (seat: Seat): SeatMapStatus => {
    const change = pending.get(seat.id);
    if (change === 'add') return 'mine';
    if (change === 'remove') return 'available';
    if (own.has(seat.id)) return 'mine';
    // "mine" from a hold this page no longer knows: not clickable until the hold is read again.
    return seat.status === 'mine' ? 'held' : seat.status;
  };

  /* ---------- Bookkeeping ---------- */

  const mark = (seats: readonly Seat[], change: PendingChange) => {
    setPending((previous) => {
      const next = new Map(previous);
      for (const seat of seats) next.set(seat.id, change);
      return next;
    });
  };
  const unmark = (seats: readonly Seat[], change: PendingChange) => {
    setPending((previous) => {
      if (!seats.some((seat) => previous.get(seat.id) === change)) return previous;
      const next = new Map(previous);
      for (const seat of seats) if (next.get(seat.id) === change) next.delete(seat.id);
      return next;
    });
  };
  const enqueue = (task: () => Promise<void>) => {
    queue.current = queue.current.then(task).catch((error: unknown) => {
      console.error(error);
    });
  };
  const currentCheckout = () =>
    queryClient.getQueryData(currentCheckoutQuery(lang).queryKey) ?? null;
  const store = (answer: Checkout) => {
    storeCheckout(queryClient, lang, answer);
  };
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: seatMapQuery(showtime.id).queryKey });
    void queryClient.invalidateQueries({ queryKey: currentCheckoutQuery(lang).queryKey });
  };

  /** Someone else holds these seats now: show it before the live event arrives, and say so. */
  const showLost = (seatIds: readonly string[]) => {
    const taken = new Set(seatIds);
    queryClient.setQueryData(seatMapQuery(showtime.id).queryKey, (map) =>
      map
        ? {
            ...map,
            seats: map.seats.map((seat) =>
              taken.has(seat.id) && seat.status === 'available'
                ? { ...seat, status: 'held' as const }
                : seat,
            ),
          }
        : map,
    );
    setLost(taken);
    setTimeout(() => {
      setLost((current) => (current === taken ? new Set() : current));
    }, 1300);
    const seats = seatIds.flatMap((id) => grid.byId.get(id) ?? []);
    toast(t('seats.lost', { seats: seatNames(seats) }), { tone: 'danger' });
  };

  const askReplace = (held: Checkout, onConfirm: () => void) => {
    setReplace({
      held,
      confirm: () => {
        replacing.current = true;
        onConfirm();
        enqueue(async () => {
          replacing.current = false;
          await Promise.resolve();
        });
      },
    });
  };

  /* ---------- Requests (run from the queue) ---------- */

  /** Holds seats: adds them to this showtime's hold, or starts a new one. False when refused. */
  const holdSeats = async (seats: Seat[], replaceExisting: boolean, retried = false) => {
    const current = currentCheckout();
    const seatIds = seats.map((seat) => seat.id);
    try {
      if (!replaceExisting && current?.showtime.id === showtime.id) {
        const params = { id: current.id };
        store(await apiRequest(addCheckoutSeats, { params, body: { seatIds }, language: lang }));
      } else {
        const body = { showtimeId: showtime.id, seatIds, replaceExisting };
        store(await apiRequest(createCheckout, { body, language: lang }));
      }
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ACTIVE_CHECKOUT_EXISTS' && !retried) {
        // This page didn't know about the hold (another tab started it): read it, then go on.
        const fresh = await queryClient.query({ ...currentCheckoutQuery(lang), staleTime: 0 });
        if (fresh?.showtime.id === showtime.id) return holdSeats(seats, false, true);
        if (fresh) {
          askReplace(fresh, () => {
            holdSeatsLater(seats, true);
          });
        }
        return false;
      }
      handleError(error, current);
      return false;
    }
  };

  /** Releases one of the visitor's seats. The last one ends the hold (docs/04 §6). */
  const releaseSeat = async (seat: Seat) => {
    const current = currentCheckout();
    if (current?.showtime.id !== showtime.id) return true;
    if (!current.seats.some((held) => held.id === seat.id)) return true;
    try {
      const params = { id: current.id, seatId: seat.id };
      store(await apiRequest(removeCheckoutSeat, { params, language: lang }));
      return true;
    } catch (error) {
      handleError(error, current);
      return false;
    }
  };

  const releaseAll = async (current: Checkout) => {
    try {
      store(await apiRequest(releaseCheckout, { params: { id: current.id }, language: lang }));
      return true;
    } catch (error) {
      handleError(error, current);
      return false;
    }
  };

  /** Moves the hold onto `target`, keeping the timer whenever the 10-person limit allows. */
  const moveHold = async (target: Seat[], replaceExisting: boolean) => {
    const current = currentCheckout();
    if (replaceExisting || current?.showtime.id !== showtime.id) {
      await holdSeats(target, replaceExisting);
      return;
    }
    const held = current.seats.flatMap((seat) => grid.byId.get(seat.id) ?? []);
    const plan = planHoldChange(held, target);
    const addAll = async () => plan.add.length === 0 || holdSeats(plan.add, false);
    const removeAll = async () => {
      for (const seat of plan.remove) if (!(await releaseSeat(seat))) return false;
      return true;
    };
    if (plan.order === 'add-first') {
      if (await addAll()) await removeAll();
    } else if (plan.order === 'remove-first') {
      if (await removeAll()) await addAll();
    } else if (await releaseAll(current)) {
      await holdSeats(target, false);
    }
  };

  const handleError = (error: unknown, current: Checkout | null) => {
    if (!(error instanceof ApiError)) {
      toast(t('seats.failed'), { tone: 'danger' });
      refresh();
      return;
    }
    switch (error.code) {
      case 'SEAT_UNAVAILABLE': {
        const details = seatIdsDetails.safeParse(error.details);
        if (details.success) showLost(details.data.seatIds);
        refresh();
        return;
      }
      case 'SEAT_LIMIT_REACHED':
        toast(t('seats.limit', { max: MAX_PEOPLE_PER_BOOKING }), { tone: 'warning' });
        return;
      case 'HOLD_EXPIRED':
        if (current) expire(current.id);
        refresh();
        return;
      case 'SALES_CLOSED':
        void queryClient.invalidateQueries({
          queryKey: showtimeQuery(lang, showtime.id).queryKey,
        });
        return;
      default:
        toast(t('seats.failed'), { tone: 'danger' });
        refresh();
    }
  };

  /* ---------- What the page calls ---------- */

  const holdSeatsLater = (seats: Seat[], replaceExisting: boolean) => {
    mark(seats, 'add');
    enqueue(async () => {
      await holdSeats(seats, replaceExisting);
      unmark(seats, 'add');
    });
  };

  /** Asks first when the visitor holds seats for another showtime; then runs `go(replace)`. */
  const withOneHold = (go: (replaceExisting: boolean) => void) => {
    const current = currentCheckout();
    if (current && current.showtime.id !== showtime.id && !replacing.current) {
      askReplace(current, () => {
        go(true);
      });
    } else {
      go(false);
    }
  };

  /** A click on a seat: picks a free seat, or lets go of one of the visitor's. */
  const toggle = (seat: Seat) => {
    const status = statusOf(seat);
    if (status === 'mine') {
      mark([seat], 'remove');
      enqueue(async () => {
        await releaseSeat(seat);
        unmark([seat], 'remove');
      });
      return;
    }
    if (status !== 'available') return;
    const people = peopleCount(grid.seats.filter((other) => statusOf(other) === 'mine'));
    if (people + seat.capacity > MAX_PEOPLE_PER_BOOKING) {
      toast(t('seats.limit', { max: MAX_PEOPLE_PER_BOOKING }), { tone: 'warning' });
      return;
    }
    withOneHold((replaceExisting) => {
      holdSeatsLater([seat], replaceExisting);
    });
  };

  /** "Best available": moves the hold onto the best group. Returns the group, if there is one. */
  const pickBest = (partySize: number): Seat[] | undefined => {
    const group = bestGroup(grid, partySize, (seat) => {
      const status = statusOf(seat);
      return status === 'available' || status === 'mine';
    });
    if (!group) {
      const people = t('seats.people', { count: partySize });
      toast(t('seats.bestNone', { people }), { tone: 'warning' });
      return undefined;
    }
    holdGroup(group);
    return group;
  };

  /** Moves the hold onto exactly these seats, keeping its timer where possible. */
  const holdGroup = (group: Seat[]) => {
    withOneHold((replaceExisting) => {
      const target = new Set(group.map((seat) => seat.id));
      const letGo = grid.seats.filter((seat) => statusOf(seat) === 'mine' && !target.has(seat.id));
      mark(group, 'add');
      mark(letGo, 'remove');
      enqueue(async () => {
        await moveHold(group, replaceExisting);
        unmark(group, 'add');
        unmark(letGo, 'remove');
      });
    });
  };

  /**
   * Holds seats chosen elsewhere (the assistant's "Select these seats", docs/05 §B1), on the
   * visitor's click there. Seats taken since are named, and the others are still held.
   */
  const pickSeats = (seatIds: readonly string[]): Seat[] => {
    const seats = seatIds.flatMap((id) => grid.byId.get(id) ?? []);
    const free = seats.filter((seat) => ['available', 'mine'].includes(statusOf(seat)));
    const taken = seats.filter((seat) => !free.includes(seat));
    if (taken.length) showLost(taken.map((seat) => seat.id));
    if (free.length) holdGroup(free);
    return free;
  };

  /** Resolves once every click so far has had its answer (before going to the checkout). */
  const settled = () => queue.current;

  return {
    statusOf,
    toggle,
    pickBest,
    pickSeats,
    settled,
    lost,
    busy: pending.size > 0,
    replace,
    closeReplace: () => {
      setReplace(null);
    },
  };
}
