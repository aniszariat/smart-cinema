/**
 * The customer's bookings (docs/04 §10). Keys start with `customer`, so signing out forgets them.
 */
import { getBooking, getBookings, type Locale } from '@smart-cinema/shared';
import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';
import { CUSTOMER_QUERY } from '../auth/authContext';

export function bookingsKey() {
  return [CUSTOMER_QUERY, 'bookings'] as const;
}

export function bookingsQuery(language: Locale) {
  return queryOptions({
    queryKey: [...bookingsKey(), 'list', language],
    queryFn: async ({ signal }) => (await apiRequest(getBookings, { language, signal })).bookings,
    staleTime: 30_000,
  });
}

export function bookingQuery(language: Locale, id: string) {
  return queryOptions({
    queryKey: [...bookingsKey(), 'one', language, id],
    queryFn: ({ signal }) => apiRequest(getBooking, { params: { id }, language, signal }),
    staleTime: 30_000,
  });
}
