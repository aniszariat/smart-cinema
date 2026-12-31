/** Enums from docs/03 §2, as Zod schemas so requests and responses are validated with them. */
import { z } from 'zod';

import { LOCALES } from './constants';

export const userRoleSchema = z.enum(['customer', 'door_staff', 'cinema_manager', 'super_admin']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const localeSchema = z.enum(LOCALES);

export const filmFormatSchema = z.enum(['2D', '3D', 'IMAX', '4DX']);
export type FilmFormat = z.infer<typeof filmFormatSchema>;

export const seatTypeSchema = z.enum(['standard', 'couple']);
export type SeatType = z.infer<typeof seatTypeSchema>;

export const seatStatusSchema = z.enum(['available', 'held', 'booked', 'blocked']);
export type SeatStatus = z.infer<typeof seatStatusSchema>;

export const showtimeStatusSchema = z.enum(['scheduled', 'cancelled']);
export type ShowtimeStatus = z.infer<typeof showtimeStatusSchema>;

export const checkoutStatusSchema = z.enum(['active', 'paid', 'expired', 'released']);
export type CheckoutStatus = z.infer<typeof checkoutStatusSchema>;

export const bookingStatusSchema = z.enum(['confirmed', 'cancelled']);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const cancelReasonSchema = z.enum(['customer', 'admin', 'showtime_cancelled']);
export type CancelReason = z.infer<typeof cancelReasonSchema>;

/** Where payment confirmation codes go (docs/01 A-07). */
export const codeChannelSchema = z.enum(['email', 'sms']);
export type CodeChannel = z.infer<typeof codeChannelSchema>;

export const paymentStatusSchema = z.enum(['succeeded', 'failed', 'refunded']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const creditRoleSchema = z.enum(['director', 'producer', 'writer', 'composer', 'cast']);
export type CreditRole = z.infer<typeof creditRoleSchema>;

export const feedbackReasonSchema = z.enum([
  'sound',
  'picture',
  'noise',
  'cleanliness',
  'seat_comfort',
  'temperature',
  'staff',
  'other',
]);
export type FeedbackReason = z.infer<typeof feedbackReasonSchema>;

export const feedbackStatusSchema = z.enum(['new', 'acknowledged', 'resolved']);
export type FeedbackStatus = z.infer<typeof feedbackStatusSchema>;

/** films.age_rating (docs/03 §4). */
export const ageRatingSchema = z.enum(['all', '12', '16', '18']);
export type AgeRating = z.infer<typeof ageRatingSchema>;
