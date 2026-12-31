import type { AdminBookingListQuery } from '@smart-cinema/shared';

/**
 * What the bookings search box looks for (docs/01 AD-07): text starting with "SC-" is the start of
 * a booking reference, anything else part of the customer's email.
 */
export function searchFilter(text: string): Pick<AdminBookingListQuery, 'reference' | 'email'> {
  const value = text.trim();
  if (value === '') return {};
  if (/^sc(-|$)/i.test(value)) return { reference: value.toUpperCase().slice(0, 9) };
  return { email: value.toLowerCase().slice(0, 254) };
}
