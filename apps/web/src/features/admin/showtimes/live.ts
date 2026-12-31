/**
 * A showtime's page stays live (docs/04 §12): it joins the showtime's room and reads the seat map
 * and figures again after every seat change, and after the connection comes back.
 */
import type { Locale } from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { createRealtimeClient, type RealtimeClient } from '../../../lib/realtime';
import { adminShowtimeQuery } from './queries';

export function useLiveShowtime(showtimeId: string, language: Locale): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let client: RealtimeClient;
    try {
      client = createRealtimeClient();
    } catch {
      // Without a real-time client the page still works; it just isn't live.
      return;
    }
    const queryKey = adminShowtimeQuery(showtimeId, language).queryKey;
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey });
    };
    client.joinShowtime(showtimeId);
    const stopSeats = client.onSeatsChanged((event) => {
      if (event.showtimeId === showtimeId) refresh();
    });
    const stopReconnect = client.onReconnect(refresh);
    return () => {
      stopSeats();
      stopReconnect();
      client.close();
    };
  }, [showtimeId, language, queryClient]);
}
