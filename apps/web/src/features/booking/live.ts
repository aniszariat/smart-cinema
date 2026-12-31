/**
 * The seat map's connection to the server while it is open (docs/04 §12): live seat changes, the
 * end of the visitor's hold, and the release when the page closes (docs/04 §6).
 */
import { buildPath, releaseCheckoutBeacon } from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useLocale } from '../../app/language';
import { createRealtimeClient, type RealtimeClient } from '../../lib/realtime';
import { useHoldEvents } from './hold';
import { currentCheckoutQuery, seatMapQuery } from './queries';

/** Joins the showtime's room and applies its seat changes to the map. */
export function useLiveSeats(showtimeId: string): void {
  const queryClient = useQueryClient();
  const lang = useLocale();
  const { expire } = useHoldEvents();

  useEffect(() => {
    let client: RealtimeClient;
    try {
      client = createRealtimeClient();
    } catch (error) {
      // Without a real-time client the map still works; it just isn't live.
      console.error(error);
      return;
    }
    const mapKey = seatMapQuery(showtimeId).queryKey;
    client.joinShowtime(showtimeId);
    const stopSeats = client.onSeatsChanged((event) => {
      if (event.showtimeId !== showtimeId) return;
      const changes = new Map(event.changes.map((change) => [change.seatId, change.status]));
      queryClient.setQueryData(mapKey, (map) =>
        map
          ? {
              ...map,
              seats: map.seats.map((seat) => {
                const status = changes.get(seat.id);
                return status === undefined ? seat : { ...seat, status };
              }),
            }
          : map,
      );
    });
    const stopExpired = client.onCheckoutExpired(({ checkoutId }) => {
      expire(checkoutId);
    });
    // Events missed while offline don't matter: read everything again (docs/04 §12).
    const stopReconnect = client.onReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: mapKey });
      void queryClient.invalidateQueries({ queryKey: currentCheckoutQuery(lang).queryKey });
    });
    return () => {
      stopSeats();
      stopExpired();
      stopReconnect();
      client.close();
    };
  }, [showtimeId, queryClient, lang, expire]);
}

/**
 * Releases this showtime's hold when the page closes or reloads, so the seats free up at once
 * (best effort: expiry frees them anyway). A page restored from the back-forward cache reads its
 * hold and map again.
 */
export function useReleaseOnClose(showtimeId: string): void {
  const queryClient = useQueryClient();
  const lang = useLocale();

  useEffect(() => {
    const checkoutKey = currentCheckoutQuery(lang).queryKey;
    const onHide = () => {
      const current = queryClient.getQueryData(checkoutKey);
      if (current?.showtime.id !== showtimeId || !('sendBeacon' in navigator)) return;
      navigator.sendBeacon(buildPath(releaseCheckoutBeacon.path, { id: current.id }));
    };
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void queryClient.invalidateQueries({ queryKey: checkoutKey });
      void queryClient.invalidateQueries({ queryKey: seatMapQuery(showtimeId).queryKey });
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    };
  }, [queryClient, lang, showtimeId]);
}
