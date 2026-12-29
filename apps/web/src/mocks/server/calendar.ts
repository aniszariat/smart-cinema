/**
 * "Add to calendar" (docs/06): an iCalendar event for a booking. The text holds names and seat
 * labels only, so it reads the same in every language.
 */
export interface CalendarBooking {
  id: string;
  reference: string;
  title: string;
  format: string;
  startsAt: string;
  endsAt: string;
  place: string;
  screen: string;
  seats: string[];
  now: number;
}

/** 2026-12-31T18:00:00.000Z → 20261231T180000Z */
function icsTime(value: string | number): string {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Escapes text values (RFC 5545 §3.3.11). */
function icsText(value: string): string {
  return value.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
}

export function bookingCalendar(booking: CalendarBooking): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smart Cinema//Tickets//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@smart-cinema`,
    `DTSTAMP:${icsTime(booking.now)}`,
    `DTSTART:${icsTime(booking.startsAt)}`,
    `DTEND:${icsTime(booking.endsAt)}`,
    `SUMMARY:${icsText(`${booking.title} (${booking.format})`)}`,
    `LOCATION:${icsText(booking.place)}`,
    `DESCRIPTION:${icsText(`${booking.reference} · ${booking.screen} · ${booking.seats.join(' ')}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
