import type { CheckoutExpiredEvent, SeatsChangedEvent } from '@smart-cinema/shared';

import type { RealtimeClient, Unsubscribe } from '../../lib/realtime';
import type { MockRealtimeHub } from './hub';

/**
 * Mock of the Socket.IO client: receives events from the in-browser hub, only for joined showtimes,
 * and always asynchronously, as over a network.
 */
export class MockRealtimeClient implements RealtimeClient {
  private readonly rooms = new Set<string>();
  private readonly seatListeners = new Set<(event: SeatsChangedEvent) => void>();
  private readonly expiryListeners = new Set<(event: CheckoutExpiredEvent) => void>();
  private readonly reconnectListeners = new Set<() => void>();
  private readonly unsubscribeHub: Unsubscribe[];
  private closed = false;
  private readonly hub: MockRealtimeHub;

  constructor(hub: MockRealtimeHub) {
    this.hub = hub;
    this.unsubscribeHub = [
      hub.subscribeSeats((event) => {
        if (this.rooms.has(event.showtimeId)) this.deliver(this.seatListeners, event);
      }),
      hub.subscribeExpiry((event) => {
        this.deliver(this.expiryListeners, event);
      }),
    ];
  }

  joinShowtime(showtimeId: string): void {
    if (this.closed || this.rooms.has(showtimeId)) return;
    this.rooms.add(showtimeId);
    this.hub.joinRoom(showtimeId);
  }

  leaveShowtime(showtimeId: string): void {
    if (this.rooms.delete(showtimeId)) this.hub.leaveRoom(showtimeId);
  }

  onSeatsChanged(listener: (event: SeatsChangedEvent) => void): Unsubscribe {
    return this.listen(this.seatListeners, listener);
  }

  onCheckoutExpired(listener: (event: CheckoutExpiredEvent) => void): Unsubscribe {
    return this.listen(this.expiryListeners, listener);
  }

  onReconnect(listener: () => void): Unsubscribe {
    return this.listen(this.reconnectListeners, listener);
  }

  /** Development and tests: act as if the connection dropped and came back. Rooms are kept. */
  simulateReconnect(): void {
    this.deliver(this.reconnectListeners, undefined);
  }

  close(): void {
    this.closed = true;
    for (const room of this.rooms) this.hub.leaveRoom(room);
    this.rooms.clear();
    for (const unsubscribe of this.unsubscribeHub) unsubscribe();
    this.seatListeners.clear();
    this.expiryListeners.clear();
    this.reconnectListeners.clear();
  }

  private listen<T>(listeners: Set<T>, listener: T): Unsubscribe {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  private deliver<T>(listeners: Set<(event: T) => void>, event: T): void {
    setTimeout(() => {
      if (this.closed) return;
      for (const listener of listeners) listener(event);
    }, 0);
  }
}
