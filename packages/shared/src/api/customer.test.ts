import { describe, expect, it } from 'vitest';

import { errorStatus, priceChangedDetailsSchema } from '../errors';
import {
  assistantCardSchema,
  feedbackBodySchema,
  getBookingCalendar,
  payCheckoutBodySchema,
  rateFilmBodySchema,
  setFavouriteGenres,
  updateMeBodySchema,
} from './index';

describe('customer error codes (docs/02 §4.3)', () => {
  it('maps the F2 codes to their statuses', () => {
    expect(errorStatus('INVALID_CREDENTIALS')).toBe(401);
    expect(errorStatus('LINK_INVALID')).toBe(400);
    expect(errorStatus('EMAIL_TAKEN')).toBe(409);
    expect(errorStatus('ACCOUNT_HAS_UPCOMING_BOOKINGS')).toBe(409);
    expect(errorStatus('FEEDBACK_CLOSED')).toBe(409);
  });

  it('gives the new total with PRICE_CHANGED', () => {
    expect(priceChangedDetailsSchema.parse({ totalTnd: 48 })).toEqual({ totalTnd: 48 });
  });
});

describe('payment', () => {
  it('asks for the expected total and declines only when asked', () => {
    expect(payCheckoutBodySchema.parse({ expectedTotalTnd: 24 })).toEqual({
      expectedTotalTnd: 24,
      simulateDecline: false,
    });
    expect(payCheckoutBodySchema.safeParse({ expectedTotalTnd: 24.5 }).success).toBe(false);
  });
});

describe('profile', () => {
  it('changes any field but at least one', () => {
    expect(updateMeBodySchema.parse({ theme: 'light' })).toEqual({ theme: 'light' });
    expect(updateMeBodySchema.safeParse({}).success).toBe(false);
    expect(updateMeBodySchema.safeParse({ language: 'es' }).success).toBe(false);
  });

  it('takes each favourite genre once', () => {
    expect(setFavouriteGenres.body.safeParse({ genres: ['drama', 'drama'] }).success).toBe(false);
    expect(setFavouriteGenres.body.parse({ genres: [] })).toEqual({ genres: [] });
  });
});

describe('ratings and feedback (BR-12, BR-13)', () => {
  it('rates 1 to 5 stars; an empty review is no review', () => {
    expect(rateFilmBodySchema.parse({ stars: 4, review: '   ' })).toEqual({
      stars: 4,
      review: null,
    });
    expect(rateFilmBodySchema.parse({ stars: 5 })).toEqual({ stars: 5, review: null });
    expect(rateFilmBodySchema.safeParse({ stars: 0 }).success).toBe(false);
    expect(rateFilmBodySchema.safeParse({ stars: 3, review: 'x'.repeat(1001) }).success).toBe(
      false,
    );
  });

  it('needs a reason for a score of 3 or lower', () => {
    expect(feedbackBodySchema.safeParse({ score: 3, reasons: [] }).success).toBe(false);
    expect(feedbackBodySchema.safeParse({ score: 2, reasons: ['sound'] }).success).toBe(true);
    expect(feedbackBodySchema.parse({ score: 5, reasons: [] })).toEqual({
      score: 5,
      reasons: [],
      comment: null,
    });
    expect(feedbackBodySchema.safeParse({ score: 4, reasons: ['staff', 'staff'] }).success).toBe(
      false,
    );
  });
});

describe('tickets and the assistant', () => {
  it('reads the calendar file as text', () => {
    expect(getBookingCalendar.responseType).toBe('text');
  });

  it('accepts booking cards and film cards with a reason', () => {
    const film = assistantCardSchema.safeParse({
      type: 'film',
      film: {
        id: '00000000-0000-4000-8000-000000000001',
        slug: 'inception-2010',
        title: 'Inception',
        originalTitle: 'Inception',
        year: 2010,
        releaseDate: '2010-07-21',
        runtimeMinutes: 148,
        ageRating: '12',
        genres: [],
        posterUrl: null,
        status: 'now_showing',
        formats: ['2D'],
        rating: null,
      },
      reason: { kind: 'genre', genre: 'Sci-fi' },
    });
    expect(film.success).toBe(true);
  });
});
