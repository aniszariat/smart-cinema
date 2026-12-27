import type { SeatsChangedEvent } from '@smart-cinema/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRealtimeClient, setRealtimeClientFactory } from '../../lib/realtime';
import { MockRealtimeHub } from './hub';
import { MockRealtimeClient } from './MockRealtimeClient';

const SHOWTIME_A = '0b6f1f3e-7a1c-4c8e-9d2a-3f5b6c7d8e9f';
const SHOWTIME_B = '7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a';
const SEAT = '1c7a2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHECKOUT = '2d8b3c4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e';

function seatsEvent(showtimeId: string): SeatsChangedEvent {
  return { showtimeId, changes: [{ seatId: SEAT, status: 'held' }] };
}

let hub: MockRealtimeHub;
let client: MockRealtimeClient;

beforeEach(() => {
  vi.useFakeTimers();
  hub = new MockRealtimeHub();
  client = new MockRealtimeClient(hub);
});

afterEach(() => {
  client.close();
  vi.useRealTimers();
});

describe('MockRealtimeClient', () => {
  it('delivers seat changes of joined showtimes only, asynchronously', () => {
    const listener = vi.fn();
    client.onSeatsChanged(listener);
    client.joinShowtime(SHOWTIME_A);

    hub.publishSeatsChanged(seatsEvent(SHOWTIME_A));
    hub.publishSeatsChanged(seatsEvent(SHOWTIME_B));
    expect(listener).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(seatsEvent(SHOWTIME_A));
  });

  it('stops delivering after leaving the showtime or unsubscribing', () => {
    const listener = vi.fn();
    const unsubscribe = client.onSeatsChanged(listener);
    client.joinShowtime(SHOWTIME_A);
    client.leaveShowtime(SHOWTIME_A);
    hub.publishSeatsChanged(seatsEvent(SHOWTIME_A));

    client.joinShowtime(SHOWTIME_A);
    unsubscribe();
    hub.publishSeatsChanged(seatsEvent(SHOWTIME_A));

    vi.runAllTimers();
    expect(listener).not.toHaveBeenCalled();
  });

  it('delivers checkout expiry and reconnect notices', () => {
    const expired = vi.fn();
    const reconnected = vi.fn();
    client.onCheckoutExpired(expired);
    client.onReconnect(reconnected);

    hub.publishCheckoutExpired({ checkoutId: CHECKOUT });
    client.simulateReconnect();
    vi.runAllTimers();

    expect(expired).toHaveBeenCalledWith({ checkoutId: CHECKOUT });
    expect(reconnected).toHaveBeenCalledOnce();
  });

  it('delivers nothing once closed, even events already on their way', () => {
    const listener = vi.fn();
    client.onSeatsChanged(listener);
    client.joinShowtime(SHOWTIME_A);
    hub.publishSeatsChanged(seatsEvent(SHOWTIME_A));
    client.close();
    hub.publishSeatsChanged(seatsEvent(SHOWTIME_A));

    vi.runAllTimers();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('MockRealtimeHub', () => {
  it('refuses events that break the contract', () => {
    expect(() => {
      hub.publishSeatsChanged({ showtimeId: 'not-a-uuid', changes: [] });
    }).toThrow();
  });
});

describe('createRealtimeClient', () => {
  it('uses the registered factory', () => {
    setRealtimeClientFactory(() => new MockRealtimeClient(hub));
    const created = createRealtimeClient();
    expect(created).toBeInstanceOf(MockRealtimeClient);
    created.close();
  });
});
