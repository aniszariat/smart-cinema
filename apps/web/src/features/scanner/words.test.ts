import type { CheckinBooking, ScanResult } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import i18n from '../../i18n';
import { SCANNER_NS } from './i18n';
import {
  describe as describeResult,
  lastScan,
  lookupStatus,
  normalizeReference,
  seatLines,
  type Words,
} from './words';

// 30 December 2026, 19:12 in Tunis (UTC+1).
const NOW = new Date('2026-12-30T18:12:00.000Z');
const en: Words = { t: i18n.getFixedT('en', SCANNER_NS), locale: 'en', now: NOW };
const ar: Words = { t: i18n.getFixedT('ar', SCANNER_NS), locale: 'ar', now: NOW };
/** Names are isolated so they keep their order in right-to-left sentences. */
const seats = (names: string) => `\u2068${names}\u2069`;

const booking: CheckinBooking = {
  id: '00000000-0000-4000-8000-000000000001',
  reference: 'SC-4WQ7NB',
  film: { title: 'Oppenheimer' },
  screen: { name: 'Salle 7' },
  startsAt: '2026-12-30T18:30:00.000Z',
  seats: [{ row: 'H', number: 3, type: 'couple' }],
  peopleCount: 2,
};

const rows = (result: ScanResult, words = en) =>
  describeResult(result, words).rows.map((row) => [row.label, row.lines.join(' / ')]);

describe('scan result wording', () => {
  it('lets a valid ticket in, with its details', () => {
    const result: ScanResult = {
      result: 'valid',
      booking,
      checkedInAt: '2026-12-30T18:12:00.000Z',
    };
    const shown = describeResult(result, en);
    expect([shown.tone, shown.title, shown.lead]).toEqual([
      'valid',
      'Valid ticket',
      'Let them in: 2 people.',
    ]);
    expect(rows(result)).toEqual([
      ['Film', 'Oppenheimer'],
      ['Screen', 'Salle 7'],
      ['Time', 'Today 19:30'],
      ['Seats', `${seats('H3')} · couple seat`],
      ['People', '2'],
      ['Checked in', '19:12'],
    ]);
    // Arabic spells two people out.
    expect(describeResult(result, ar).lead).toBe('اسمح بالدخول: شخصان.');
  });

  it('says when and by whom a used ticket was checked in', () => {
    const used: ScanResult = {
      result: 'already_used',
      booking,
      checkedInAt: '2026-12-30T18:04:00.000Z',
      checkedInBy: 'Salma Gharsallah',
    };
    expect(describeResult(used, en)).toMatchObject({
      tone: 'used',
      title: 'Already used',
      lead: 'This ticket was checked in today at 19:04 by Salma Gharsallah.',
    });
    expect(rows(used).at(-1)).toEqual(['Reference', 'SC-4WQ7NB']);
    expect(
      describeResult({ ...used, checkedInAt: '2026-12-29T20:10:00.000Z', checkedInBy: null }, en)
        .lead,
    ).toBe('This ticket was checked in yesterday at 21:10.');
  });

  it('gives the opening and closing times of the entry window', () => {
    const early = describeResult(
      { result: 'too_early', booking, opensAt: '2026-12-31T19:50:00.000Z' },
      en,
    );
    expect([early.tone, early.title, early.lead]).toEqual([
      'refused',
      'Too early',
      'Entry opens tomorrow at 20:50, 60 minutes before the show.',
    ]);
    expect(
      describeResult({ result: 'too_late', booking, closedAt: '2026-12-30T18:00:00.000Z' }, en)
        .lead,
    ).toBe('Entry closed today at 19:00, 30 minutes after the start.');
    expect(
      describeResult({ result: 'too_early', booking, opensAt: '2027-01-02T19:50:00.000Z' }, en)
        .lead,
    ).toBe('Entry opens on 2 Jan at 20:50, 60 minutes before the show.');
  });

  it('says who cancelled, and names the cinema of a ticket for elsewhere', () => {
    const cancelled: ScanResult = {
      result: 'cancelled',
      booking,
      cancelledAt: '2026-12-30T09:05:00.000Z',
      cancelReason: 'showtime_cancelled',
    };
    expect(describeResult(cancelled, en).lead).toBe(
      'This showtime was cancelled and the booking refunded. Don’t let them in.',
    );
    expect(rows(cancelled)).toEqual([
      ['Film', 'Oppenheimer'],
      ['Screen', 'Salle 7'],
      ['Time', 'Today 19:30'],
      ['Cancelled', 'Today 10:05'],
      ['Reference', 'SC-4WQ7NB'],
    ]);
    const elsewhere: ScanResult = {
      result: 'wrong_cinema',
      reference: 'SC-M3D9XA',
      cinema: { name: 'Pathé Tunis City' },
    };
    expect(describeResult(elsewhere, en).lead).toBe(
      'This ticket is for Pathé Tunis City. It can’t be used here.',
    );
    expect(rows(elsewhere)).toEqual([
      ['Cinema', 'Pathé Tunis City'],
      ['Reference', 'SC-M3D9XA'],
    ]);
    expect(describeResult({ result: 'unknown' }, en)).toMatchObject({
      tone: 'refused',
      title: 'Unknown ticket',
      rows: [],
    });
  });

  it('lists each seat type on its own line', () => {
    expect(
      seatLines(
        [
          { row: 'E', number: 4, type: 'standard' },
          { row: 'E', number: 5, type: 'standard' },
          { row: 'H', number: 3, type: 'couple' },
          { row: 'H', number: 5, type: 'couple' },
        ],
        en,
      ),
    ).toEqual([seats('E4, E5'), `${seats('H3, H5')} · couple seats`]);
  });

  it('sums up the last scan and a lookup', () => {
    expect(
      lastScan(
        { result: 'valid', booking, checkedInAt: '2026-12-30T18:12:00.000Z' },
        '2026-12-30T18:12:00.000Z',
        en,
      ),
    ).toEqual({
      title: 'Last scan: valid · 2 people',
      detail: `${seats('Oppenheimer')} · ${seats('Salle 7')} · 19:30 · ${seats('H3')} · at 19:12`,
    });
    expect(lastScan({ result: 'unknown' }, '2026-12-30T18:12:00.000Z', en)).toEqual({
      title: 'Last scan: unknown ticket',
      detail: 'at 19:12',
    });
    expect(lookupStatus({ result: 'ready', booking }, en)).toEqual({
      tone: 'valid',
      text: 'Not checked in yet',
    });
    expect(
      lookupStatus(
        {
          result: 'already_used',
          booking,
          checkedInAt: '2026-12-30T18:04:00.000Z',
          checkedInBy: 'Salma Gharsallah',
        },
        en,
      ),
    ).toEqual({ tone: 'used', text: 'Checked in today at 19:04 by Salma Gharsallah' });
  });
});

describe('booking reference', () => {
  it('accepts the reference with or without SC and the dash', () => {
    expect(normalizeReference('SC-7K4Q2M')).toBe('SC-7K4Q2M');
    expect(normalizeReference('sc-7k4q2m')).toBe('SC-7K4Q2M');
    expect(normalizeReference('SC7K4Q2M')).toBe('SC-7K4Q2M');
    expect(normalizeReference(' 7K4Q2M ')).toBe('SC-7K4Q2M');
    expect(normalizeReference('SC-7K4Q2')).toBeNull();
    expect(normalizeReference('XY-7K4Q2M')).toBeNull();
    expect(normalizeReference('')).toBeNull();
  });
});
