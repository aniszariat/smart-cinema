import { describe, expect, it } from 'vitest';

import { buildPath } from '../endpoint';
import { validationDetailsSchema, validationErrorBody } from '../errors';
import { localeFromHeader, pickLocalized } from '../locale';
import { searchParamsToObject } from '../primitives';
import { sendAssistantMessage } from './assistant';
import {
  filmListQuerySchema,
  getFilmShowtimes,
  recommendationsQuerySchema,
  seatSchema,
} from './index';
import { createCheckout, recommendationReasonSchema } from './index';
import { emailSchema, passwordSchema, registerBodySchema, signInBodySchema } from './index';

const SEAT_IDS = Array.from(
  { length: 11 },
  (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
);
const SHOWTIME_ID = '11111111-1111-4111-8111-111111111111';

describe('language of answers', () => {
  it('picks the preferred supported language of an Accept-Language header', () => {
    expect(localeFromHeader('ar-TN,ar;q=0.9,en;q=0.5')).toBe('ar');
    expect(localeFromHeader('es-ES,de;q=0.8,en;q=0.7')).toBe('de');
    expect(localeFromHeader('en;q=0.2,fr;q=0.9')).toBe('fr');
    expect(localeFromHeader('en;q=0,de')).toBe('de');
  });

  it('falls back to French', () => {
    expect(localeFromHeader(undefined)).toBe('fr');
    expect(localeFromHeader('')).toBe('fr');
    expect(localeFromHeader('*')).toBe('fr');
  });

  it('falls back to English, then French, for missing translations (BR-16)', () => {
    expect(pickLocalized({ fr: 'Bonjour', en: 'Hello', de: 'Hallo' }, 'de')).toBe('Hallo');
    expect(pickLocalized({ fr: 'Bonjour', en: 'Hello' }, 'ar')).toBe('Hello');
    expect(pickLocalized({ fr: 'Bonjour' }, 'de')).toBe('Bonjour');
  });
});

describe('query strings', () => {
  it('reads repeated parameters as lists and single ones as one-item lists', () => {
    const raw = searchParamsToObject(new URLSearchParams('genre=drama&genre=comedy&format=IMAX'));
    expect(raw).toEqual({ genre: ['drama', 'comedy'], format: 'IMAX' });
    const query = filmListQuerySchema.parse(raw);
    expect(query.genre).toEqual(['drama', 'comedy']);
    expect(query.format).toEqual(['IMAX']);
    expect(query.status).toBe('now_showing');
  });

  it('rejects unknown values', () => {
    expect(filmListQuerySchema.safeParse({ format: '5D' }).success).toBe(false);
    expect(filmListQuerySchema.safeParse({ date: '2027-02-30' }).success).toBe(false);
    expect(filmListQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
  });

  it('turns numbers in the query into numbers, within limits', () => {
    expect(recommendationsQuerySchema.parse({ limit: '8' }).limit).toBe(8);
    expect(recommendationsQuerySchema.parse({}).limit).toBe(10);
    expect(recommendationsQuerySchema.safeParse({ limit: '50' }).success).toBe(false);
  });

  it('builds nested paths', () => {
    expect(buildPath(getFilmShowtimes.path, { slug: 'inception-2010' })).toBe(
      '/api/films/inception-2010/showtimes',
    );
  });
});

describe('VALIDATION_FAILED details', () => {
  it('lists each invalid field with a dotted path', () => {
    const result = createCheckout.body.safeParse({ showtimeId: 'nope', seatIds: ['x'] });
    expect(result.success).toBe(false);
    if (result.success) return;
    const body = validationErrorBody(result.error);
    expect(body.error.code).toBe('VALIDATION_FAILED');
    const details = validationDetailsSchema.parse(body.error.details);
    expect(details.issues.map((issue) => issue.path).sort()).toEqual(['seatIds.0', 'showtimeId']);
  });
});

describe('checkouts', () => {
  it('holds 1 to 10 different seats', () => {
    const body = (seatIds: string[]) =>
      createCheckout.body.safeParse({ showtimeId: SHOWTIME_ID, seatIds });
    expect(body(SEAT_IDS.slice(0, 1)).success).toBe(true);
    expect(body(SEAT_IDS.slice(0, 10)).success).toBe(true);
    expect(body(SEAT_IDS.slice(0, 11)).success).toBe(false);
    expect(body([]).success).toBe(false);
    expect(body([SEAT_IDS[0] ?? '', SEAT_IDS[0] ?? '']).success).toBe(false);
  });

  it('replaces another checkout only when asked', () => {
    const parsed = createCheckout.body.parse({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_IDS[0]] });
    expect(parsed.replaceExisting).toBe(false);
  });

  it('knows a couple seat seats 2 people, and nothing else', () => {
    const seat = {
      id: SHOWTIME_ID,
      row: 'K',
      number: 3,
      gridRow: 10,
      gridCol: 6,
      type: 'couple',
      capacity: 2,
      status: 'mine',
    };
    expect(seatSchema.safeParse(seat).success).toBe(true);
    expect(seatSchema.safeParse({ ...seat, capacity: 3 }).success).toBe(false);
    expect(seatSchema.safeParse({ ...seat, status: 'reserved' }).success).toBe(false);
  });
});

describe('recommendation reasons', () => {
  it('carry the values their sentence needs', () => {
    expect(recommendationReasonSchema.safeParse({ kind: 'popular', cinema: null }).success).toBe(
      true,
    );
    expect(
      recommendationReasonSchema.safeParse({ kind: 'similar_rated', film: 'Heat', stars: 5 })
        .success,
    ).toBe(true);
    expect(
      recommendationReasonSchema.safeParse({ kind: 'similar_rated', film: 'Heat' }).success,
    ).toBe(false);
  });
});

describe('assistant', () => {
  const user = (content: string) => ({ role: 'user' as const, content });

  it('takes up to 12 messages ending with the visitor’s', () => {
    const body = (messages: { role: 'user' | 'assistant'; content: string }[]) =>
      sendAssistantMessage.body.safeParse({ messages, locale: 'fr' });
    expect(body([user('Une comédie ce soir ?')]).success).toBe(true);
    expect(body([user('Hi'), { role: 'assistant', content: 'Hello' }]).success).toBe(false);
    expect(body(Array.from({ length: 13 }, () => user('Hi'))).success).toBe(false);
    expect(body([]).success).toBe(false);
  });

  it('limits a message to 500 characters', () => {
    const body = (content: string) =>
      sendAssistantMessage.body.safeParse({ messages: [user(content)], locale: 'en' });
    expect(body('a'.repeat(500)).success).toBe(true);
    expect(body('a'.repeat(501)).success).toBe(false);
    expect(body('   ').success).toBe(false);
  });
});

describe('account forms', () => {
  it('keeps one spelling of an email address', () => {
    expect(emailSchema.parse('  Name@Example.COM ')).toBe('name@example.com');
    expect(emailSchema.safeParse('name@example').success).toBe(false);
  });

  it('asks for passwords of 8 to 128 characters, kept as typed', () => {
    expect(passwordSchema.safeParse('1234567').success).toBe(false);
    expect(passwordSchema.parse(' 12345678 ')).toBe(' 12345678 ');
    expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false);
  });

  it('registers with names, email, password and language', () => {
    const body = registerBodySchema.parse({
      firstName: ' Leila ',
      lastName: 'Ben Salah',
      email: 'leila@example.com',
      password: 'popcorn-night',
      language: 'ar',
    });
    expect(body.firstName).toBe('Leila');
    expect(registerBodySchema.safeParse({ ...body, firstName: '  ' }).success).toBe(false);
    expect(signInBodySchema.safeParse({ email: 'leila@example.com', password: 'x' }).success).toBe(
      true,
    );
  });
});
