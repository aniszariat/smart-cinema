import {
  getAdminBooking,
  getAdminBookings,
  type AdminBookingListQuery,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/** One page of bookings for the search and filters, by showtime start. */
export function adminBookingsQuery(language: Locale, query: AdminBookingListQuery) {
  return queryOptions({
    queryKey: adminKey('bookings', 'list', language, query),
    queryFn: ({ signal }) => apiRequest(getAdminBookings, { query, language, signal }),
  });
}

export function adminBookingQuery(id: string, language: Locale) {
  return queryOptions({
    queryKey: adminKey('bookings', 'detail', id, language),
    queryFn: ({ signal }) => apiRequest(getAdminBooking, { params: { id }, language, signal }),
  });
}

/**
 * After a booking is cancelled: the booking lists, its showtime (seats and figures), the dashboard
 * the reports, whose refunds and sales change, and the audit log.
 */
export function refreshBookings(queryClient: QueryClient): Promise<void> {
  return Promise.all(
    ['bookings', 'showtimes', 'dashboard', 'reports', 'audit'].map((part) =>
      queryClient.invalidateQueries({ queryKey: adminKey(part) }),
    ),
  ).then(() => undefined);
}
