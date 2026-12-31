import { describe, expect, it } from 'vitest';

import {
  apiErrorSchema,
  buildPath,
  ERROR_CODES,
  errorBody,
  errorStatus,
  getHealth,
  isLocale,
  isRtl,
  LOCALES,
  priceTndSchema,
  seatsChangedEventSchema,
  slugSchema,
} from './index';

describe('constants', () => {
  it('lists the four interface languages with Arabic right to left', () => {
    expect(LOCALES).toEqual(['fr', 'ar', 'en', 'de']);
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('fr')).toBe(false);
  });

  it('recognises supported languages only', () => {
    expect(isLocale('de')).toBe(true);
    expect(isLocale('es')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe('errors', () => {
  it('maps codes to the HTTP statuses of docs/02 §4.3', () => {
    expect(errorStatus('VALIDATION_FAILED')).toBe(400);
    expect(errorStatus('SEAT_LIMIT_REACHED')).toBe(400);
    expect(errorStatus('PAYMENT_DECLINED')).toBe(402);
    expect(errorStatus('EMAIL_NOT_VERIFIED')).toBe(403);
    expect(errorStatus('SEAT_UNAVAILABLE')).toBe(409);
    expect(errorStatus('SALES_CLOSED')).toBe(409);
    expect(errorStatus('ASSISTANT_LIMIT_REACHED')).toBe(429);
  });

  it('builds error bodies that match the error schema', () => {
    for (const code of ERROR_CODES) {
      expect(apiErrorSchema.safeParse(errorBody(code, 'Message')).success).toBe(true);
    }
    const withDetails = errorBody('SEAT_UNAVAILABLE', 'Taken', { seatIds: ['a'] });
    expect(withDetails.error.details).toEqual({ seatIds: ['a'] });
  });

  it('rejects unknown error codes', () => {
    expect(apiErrorSchema.safeParse({ error: { code: 'OOPS', message: 'x' } }).success).toBe(false);
  });
});

describe('primitives', () => {
  it('accepts whole dinars only', () => {
    expect(priceTndSchema.safeParse(14).success).toBe(true);
    expect(priceTndSchema.safeParse(14.5).success).toBe(false);
    expect(priceTndSchema.safeParse(0).success).toBe(false);
  });

  it('accepts URL-safe slugs only', () => {
    expect(slugSchema.safeParse('inception-2010').success).toBe(true);
    expect(slugSchema.safeParse('Inception 2010').success).toBe(false);
    expect(slugSchema.safeParse('a--b').success).toBe(false);
  });
});

describe('endpoints', () => {
  it('builds full paths with encoded parameters', () => {
    expect(buildPath(getHealth.path, {})).toBe('/api/health');
    expect(buildPath('/films/:slug/showtimes', { slug: 'dune-part-two-2024' })).toBe(
      '/api/films/dune-part-two-2024/showtimes',
    );
    expect(buildPath('/checkouts/:id/seats/:seatId', { id: 'a b', seatId: 'c' })).toBe(
      '/api/checkouts/a%20b/seats/c',
    );
  });

  it('validates the health response', () => {
    const ok = { status: 'ok', time: '2026-12-27T21:00:00+01:00' };
    expect(getHealth.response.safeParse(ok).success).toBe(true);
    expect(getHealth.response.safeParse({ status: 'down', time: ok.time }).success).toBe(false);
  });
});

describe('realtime events', () => {
  it('validates seat changes', () => {
    const event = {
      showtimeId: '0b6f1f3e-7a1c-4c8e-9d2a-3f5b6c7d8e9f',
      changes: [{ seatId: '1c7a2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', status: 'held' }],
    };
    expect(seatsChangedEventSchema.safeParse(event).success).toBe(true);
    expect(seatsChangedEventSchema.safeParse({ ...event, changes: [] }).success).toBe(false);
  });
});
