/**
 * The mock server side of real-time events. Mock handlers publish here after a change, as the API
 * broadcasts after commit (docs/04 §12). It also counts who watches each showtime room, so the mock
 * server simulates other visitors only on open seat maps.
 */
import {
  checkoutExpiredEventSchema,
  seatsChangedEventSchema,
  type CheckoutExpiredEvent,
  type SeatsChangedEvent,
} from '@smart-cinema/shared';

type Listener<T> = (event: T) => void;

export class MockRealtimeHub {
  private readonly seatListeners = new Set<Listener<SeatsChangedEvent>>();
  private readonly expiryListeners = new Set<Listener<CheckoutExpiredEvent>>();
  private readonly watchers = new Map<string, number>();

  /** Broadcast to the room `showtime:<id>`. The event is checked against the contract first. */
  publishSeatsChanged(event: SeatsChangedEvent): void {
    const checked = seatsChangedEventSchema.parse(event);
    for (const listener of this.seatListeners) listener(checked);
  }

  /** Send to the visitor's private room. In the browser mock there is only one visitor. */
  publishCheckoutExpired(event: CheckoutExpiredEvent): void {
    const checked = checkoutExpiredEventSchema.parse(event);
    for (const listener of this.expiryListeners) listener(checked);
  }

  subscribeSeats(listener: Listener<SeatsChangedEvent>): () => void {
    this.seatListeners.add(listener);
    return () => this.seatListeners.delete(listener);
  }

  subscribeExpiry(listener: Listener<CheckoutExpiredEvent>): () => void {
    this.expiryListeners.add(listener);
    return () => this.expiryListeners.delete(listener);
  }

  /** A client joined the room `showtime:<id>`. */
  joinRoom(showtimeId: string): void {
    this.watchers.set(showtimeId, (this.watchers.get(showtimeId) ?? 0) + 1);
  }

  leaveRoom(showtimeId: string): void {
    const count = (this.watchers.get(showtimeId) ?? 0) - 1;
    if (count > 0) this.watchers.set(showtimeId, count);
    else this.watchers.delete(showtimeId);
  }

  /** Showtimes at least one client is watching. */
  watchedShowtimes(): string[] {
    return [...this.watchers.keys()];
  }
}

/** The hub shared by the mock handlers and the mock clients of this browser tab. */
export const mockRealtimeHub = new MockRealtimeHub();
