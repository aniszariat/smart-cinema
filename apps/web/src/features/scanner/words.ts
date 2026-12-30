/**
 * What the scanner says about a result (docs/01 D-02, the approved D3 result screens): the colour,
 * the title, the sentence under it and the detail rows. Pure functions, so every result is tested
 * in every language without a camera.
 */
import {
  addDays,
  CHECK_IN_CLOSES_MINUTES_AFTER,
  CHECK_IN_OPENS_MINUTES_BEFORE,
  tunisToday,
  type CheckinBooking,
  type Locale,
  type LookupOutcome,
  type ScanResult,
} from '@smart-cinema/shared';
import type { TFunction } from 'i18next';

import { formatDay, formatTime } from '../../lib/format';
import { seatNames } from '../booking/useSeatHold';

type Translate = TFunction<'scanner'>;

export interface Words {
  t: Translate;
  locale: Locale;
  now: Date;
}

/** Green for valid, amber for already used, red for every other problem (docs/06, door staff). */
export type Tone = 'valid' | 'used' | 'refused';

export function toneOf(kind: ScanResult['result']): Tone {
  if (kind === 'valid') return 'valid';
  if (kind === 'already_used') return 'used';
  return 'refused';
}

/** A short buzz for valid, two for already used, two long ones for a refusal. */
export const VIBRATION: Record<Tone, number[]> = {
  valid: [120],
  used: [150, 90, 150],
  refused: [350, 120, 350],
};

function dayOf(iso: string, { now }: Words): 'today' | 'tomorrow' | 'yesterday' | null {
  const day = tunisToday(new Date(iso));
  const today = tunisToday(now);
  if (day === today) return 'today';
  if (day === addDays(today, 1)) return 'tomorrow';
  if (day === addDays(today, -1)) return 'yesterday';
  return null;
}

function dateOf(iso: string, { locale }: Words): string {
  return formatDay(tunisToday(new Date(iso)), locale, { day: 'numeric', month: 'short' });
}

/** Inside a sentence: "today at 19:04", "tomorrow at 20:50", "on 2 Jan at 19:00". */
export function whenPhrase(iso: string, words: Words): string {
  const time = formatTime(iso, words.locale);
  const day = dayOf(iso, words);
  return day
    ? words.t(`when.${day}`, { time })
    : words.t('when.day', { date: dateOf(iso, words), time });
}

/** In a row: "Today 19:30", "Tomorrow 21:50", "2 Jan 19:00". */
export function whenLabel(iso: string, words: Words): string {
  const time = formatTime(iso, words.locale);
  const day = dayOf(iso, words);
  return day ? words.t(`day.${day}`, { time }) : `${dateOf(iso, words)} ${time}`;
}

/** One line per seat type, as the seats are listed (row then number): "E4, E5", "H3 · couple seat". */
export function seatLines(seats: CheckinBooking['seats'], { t }: Words): string[] {
  const standard = seats.filter((seat) => seat.type === 'standard');
  const couple = seats.filter((seat) => seat.type === 'couple');
  return [
    ...(standard.length ? [seatNames(standard)] : []),
    ...(couple.length ? [t('couple', { count: couple.length, seats: seatNames(couple) })] : []),
  ];
}

export interface Row {
  label: string;
  /** Several lines for seats of both types. */
  lines: string[];
}

function bookingRows(booking: CheckinBooking, words: Words): Row[] {
  const { t } = words;
  return [
    { label: t('row.film'), lines: [booking.film.title] },
    { label: t('row.screen'), lines: [booking.screen.name] },
    { label: t('row.time'), lines: [whenLabel(booking.startsAt, words)] },
    { label: t('row.seats'), lines: seatLines(booking.seats, words) },
  ];
}

const referenceRow = (reference: string, { t }: Words): Row => ({
  label: t('row.reference'),
  lines: [reference],
});

export interface Described {
  tone: Tone;
  title: string;
  lead: string;
  rows: Row[];
}

/** The result screen's words for a scan, a check-in or a lookup's "See why". */
export function describe(result: ScanResult, words: Words): Described {
  const { t } = words;
  const tone = toneOf(result.result);
  const title = t(`result.${result.result}.title`);
  switch (result.result) {
    case 'valid':
      return {
        tone,
        title,
        lead: t('result.valid.lead', { count: result.booking.peopleCount }),
        rows: [
          ...bookingRows(result.booking, words),
          { label: t('row.people'), lines: [String(result.booking.peopleCount)] },
          { label: t('row.checkedIn'), lines: [formatTime(result.checkedInAt, words.locale)] },
        ],
      };
    case 'already_used': {
      const when = whenPhrase(result.checkedInAt, words);
      return {
        tone,
        title,
        lead: result.checkedInBy
          ? t('result.already_used.lead', { when, name: result.checkedInBy })
          : t('result.already_used.leadNoName', { when }),
        rows: [
          ...bookingRows(result.booking, words),
          referenceRow(result.booking.reference, words),
        ],
      };
    }
    case 'cancelled':
      return {
        tone,
        title,
        lead: t(`result.cancelled.lead.${result.cancelReason}`),
        rows: [
          ...bookingRows(result.booking, words).slice(0, 3),
          { label: t('row.cancelled'), lines: [whenLabel(result.cancelledAt, words)] },
          referenceRow(result.booking.reference, words),
        ],
      };
    case 'wrong_cinema':
      return {
        tone,
        title,
        lead: t('result.wrong_cinema.lead', { cinema: result.cinema.name }),
        rows: [
          { label: t('row.cinema'), lines: [result.cinema.name] },
          referenceRow(result.reference, words),
        ],
      };
    case 'too_early':
      return {
        tone,
        title,
        lead: t('result.too_early.lead', {
          when: whenPhrase(result.opensAt, words),
          minutes: CHECK_IN_OPENS_MINUTES_BEFORE,
        }),
        rows: [
          ...bookingRows(result.booking, words),
          referenceRow(result.booking.reference, words),
        ],
      };
    case 'too_late':
      return {
        tone,
        title,
        lead: t('result.too_late.lead', {
          when: whenPhrase(result.closedAt, words),
          minutes: CHECK_IN_CLOSES_MINUTES_AFTER,
        }),
        rows: [
          ...bookingRows(result.booking, words),
          referenceRow(result.booking.reference, words),
        ],
      };
    case 'unknown':
      return { tone, title, lead: t('result.unknown.lead'), rows: [] };
  }
}

/**
 * Keeps a name in its own direction inside a sentence or a list: "Pathé Azur City · Walid Mejri"
 * reads cinema first in Arabic too, instead of becoming one left-to-right run.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}

/**
 * The camera screen's reminder of the last scan: "Last scan: valid · 2 people", then
 * "Oppenheimer · Salle 7 · 19:30 · H3 · at 19:12".
 */
export function lastScan(result: ScanResult, at: string, words: Words) {
  const { t, locale } = words;
  const atTime = t('last.at', { time: formatTime(at, locale) });
  const title =
    result.result === 'valid'
      ? t('last.valid', { count: result.booking.peopleCount })
      : t(`last.${result.result}`);
  if (result.result === 'unknown') return { title, detail: atTime };
  if (result.result === 'wrong_cinema') {
    return {
      title,
      detail: [isolate(result.cinema.name), isolate(result.reference), atTime].join(' · '),
    };
  }
  const { booking } = result;
  return {
    title,
    detail: [
      isolate(booking.film.title),
      isolate(booking.screen.name),
      formatTime(booking.startsAt, locale),
      seatNames(booking.seats),
      atTime,
    ].join(' · '),
  };
}

/** The lookup card's status line and colour: what checking the booking in now would give. */
export function lookupStatus(outcome: LookupOutcome, words: Words): { tone: Tone; text: string } {
  const { t } = words;
  switch (outcome.result) {
    case 'ready':
      return { tone: 'valid', text: t('lookup.ready') };
    case 'already_used': {
      const when = whenPhrase(outcome.checkedInAt, words);
      return {
        tone: 'used',
        text: outcome.checkedInBy
          ? t('lookup.used', { when, name: outcome.checkedInBy })
          : t('lookup.usedNoName', { when }),
      };
    }
    case 'cancelled':
      return { tone: 'refused', text: t('lookup.cancelled') };
    case 'too_early':
      return {
        tone: 'refused',
        text: t('lookup.early', { when: whenPhrase(outcome.opensAt, words) }),
      };
    case 'too_late':
      return {
        tone: 'refused',
        text: t('lookup.late', { when: whenPhrase(outcome.closedAt, words) }),
      };
  }
}

/** What the reference field keeps as it's typed: capitals, digits and the dash. */
export function cleanReference(typed: string): string {
  return typed.toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

/**
 * The reference to look up, or null when it can't be one. "SC-7K4Q2M", "SC7K4Q2M" and "7K4Q2M"
 * all mean SC-7K4Q2M: typing the dash on a phone takes another keyboard.
 */
export function normalizeReference(typed: string): string | null {
  const match = /^(?:SC-?)?([A-Z0-9]{6})$/.exec(cleanReference(typed));
  return match ? `SC-${match[1] ?? ''}` : null;
}
