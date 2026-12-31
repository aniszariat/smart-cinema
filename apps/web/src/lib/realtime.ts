/**
 * Live seat updates (docs/02 §6 and §8.2, docs/04 §12). Pages talk to this interface only:
 * the Socket.IO client is built with the API (phase B2); until then the mock API registers a mock
 * client that simulates the server.
 */
import type { CheckoutExpiredEvent, SeatsChangedEvent } from '@smart-cinema/shared';

export type Unsubscribe = () => void;

export interface RealtimeClient {
  /** Start receiving `seats:changed` for a showtime (room `showtime:<id>`). */
  joinShowtime(showtimeId: string): void;
  leaveShowtime(showtimeId: string): void;
  /** Changed seats of a joined showtime, sent after every committed change. */
  onSeatsChanged(listener: (event: SeatsChangedEvent) => void): Unsubscribe;
  /** The visitor's own checkout expired (private room `holder:<id>`). */
  onCheckoutExpired(listener: (event: CheckoutExpiredEvent) => void): Unsubscribe;
  /**
   * The connection came back. Joined rooms are joined again automatically; the page reloads the full
   * seat map, so events missed while offline don't matter.
   */
  onReconnect(listener: () => void): Unsubscribe;
  /** Leave every room and stop. The seat map page opens a client and closes it when it unmounts. */
  close(): void;
}

let factory: (() => RealtimeClient) | undefined;

/** Called once at startup: by the mock API in development, by the Socket.IO client from B2. */
export function setRealtimeClientFactory(create: () => RealtimeClient): void {
  factory = create;
}

export function createRealtimeClient(): RealtimeClient {
  if (!factory) {
    throw new Error(
      'No real-time client: mock the guest area (VITE_MOCK_AREAS) until the Socket.IO client exists (phase B2).',
    );
  }
  return factory();
}
