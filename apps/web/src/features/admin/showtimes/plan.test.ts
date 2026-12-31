import type { AdminShowtime, PlannerCinema } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import {
  axisHours,
  clashesWith,
  clock,
  draftProblems,
  emptyDraft,
  minutesInto,
  nextFreeStart,
  parseClock,
  previewOf,
  repeatDays,
  versionChoices,
  versionFields,
  type ShowtimeDraft,
} from './plan';

// Africa/Tunis is UTC+1 all year: 20:00 there is 19:00 UTC.
const DAY = '2027-01-20';

function show(
  startsAt: string,
  blockedUntil: string,
  extra: Partial<AdminShowtime> = {},
): AdminShowtime {
  return {
    id: `show-${startsAt}`,
    film: { id: 'film-1', title: 'Oppenheimer', runtimeMinutes: 180 },
    cinema: { id: 'cinema-1', name: 'Pathé Azur City' },
    screen: { id: 'screen-1', name: 'Salle 3' },
    startsAt,
    endsAt: startsAt,
    blockedUntil,
    format: '2D',
    audioLanguage: 'en',
    subtitleLanguage: 'fr',
    version: 'original',
    status: 'scheduled',
    bookedPeople: 0,
    capacity: 120,
    layoutVersion: 1,
    ...extra,
  };
}

// 20:00–23:15, the screen busy until 23:30 with cleaning.
const evening = show('2027-01-20T19:00:00.000Z', '2027-01-20T22:30:00.000Z');

const cinemas: PlannerCinema[] = [
  {
    id: 'cinema-1',
    name: 'Pathé Azur City',
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: [
      { id: 'screen-1', name: 'Salle 3', formats: ['2D', '3D'], layoutVersion: 1, capacity: 120 },
    ],
  },
];

const tunis = (time: string) => new Date(`${DAY}T${time}:00+01:00`);

describe('timeline', () => {
  it('places times in minutes after the day’s midnight in Tunis', () => {
    expect(minutesInto(DAY, '2027-01-20T19:00:00.000Z')).toBe(20 * 60);
    expect(minutesInto(DAY, '2027-01-20T23:30:00.000Z')).toBe(24 * 60 + 30);
    expect(clock(24 * 60 + 30)).toBe('00:30');
    expect(clock(21 * 60 + 5)).toBe('21:05');
  });

  it('reads only times on a 24-hour clock', () => {
    expect(parseClock('21:05')).toBe(21 * 60 + 5);
    expect(parseClock('00:00')).toBe(0);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('9:05')).toBeNull();
    expect(parseClock('')).toBeNull();
  });

  it('runs from 10:00 to midnight, longer when shows do, and never past 06:00', () => {
    expect(axisHours([])).toEqual({ from: 10, to: 24 });
    expect(axisHours([{ start: 9 * 60 + 30, busyUntil: 26 * 60 + 10 }])).toEqual({
      from: 9,
      to: 27,
    });
    expect(axisHours([{ start: 23 * 60, busyUntil: 33 * 60 }])).toEqual({ from: 10, to: 30 });
  });
});

describe('clashes', () => {
  it('counts the cleaning after a show, and lets the next one start when it ends', () => {
    const at = (start: string, end: string) =>
      clashesWith([evening], 'screen-1', tunis(start), tunis(end));
    expect(at('23:15', '23:59')).toEqual([evening]);
    expect(at('23:30', '23:59')).toEqual([]);
    // A show whose cleaning ends right at 20:00 doesn't clash either.
    expect(at('16:45', '20:00')).toEqual([]);
    expect(at('16:45', '20:01')).toEqual([evening]);
  });

  it('ignores other screens and cancelled showtimes', () => {
    const cancelled = { ...evening, status: 'cancelled' as const };
    expect(clashesWith([cancelled], 'screen-1', tunis('21:00'), tunis('22:00'))).toEqual([]);
    expect(clashesWith([evening], 'screen-2', tunis('21:00'), tunis('22:00'))).toEqual([]);
  });

  it('previews a new show: the film plus pre-show, then cleaning, and what it clashes with', () => {
    const draft = { screenId: 'screen-1', start: '17:00' };
    expect(previewOf(draft, DAY, cinemas, 180, [evening])).toEqual({
      screenName: 'Salle 3',
      start: 17 * 60,
      end: 20 * 60 + 15,
      busyUntil: 20 * 60 + 30,
      runtime: 180,
      preshow: 15,
      clashes: [evening],
    });
    expect(previewOf({ ...draft, start: '23:30' }, DAY, cinemas, 180, [evening])?.clashes).toEqual(
      [],
    );
    expect(previewOf({ ...draft, start: '' }, DAY, cinemas, 180, [])).toBeNull();
    expect(previewOf(draft, DAY, cinemas, undefined, [])).toBeNull();
  });

  it('suggests the screen’s next free time, rounded up to a quarter hour', () => {
    const late = show('2027-01-20T19:00:00.000Z', '2027-01-20T22:22:00.000Z');
    expect(nextFreeStart([late], 'screen-1', DAY)).toBe(23 * 60 + 30);
    expect(nextFreeStart([evening], 'screen-1', DAY)).toBe(23 * 60 + 30);
    const pastMidnight = show('2027-01-20T21:00:00.000Z', '2027-01-21T00:20:00.000Z');
    expect(nextFreeStart([pastMidnight], 'screen-1', DAY)).toBeNull();
    expect(nextFreeStart([], 'screen-1', DAY)).toBeNull();
  });
});

describe('repeats and versions', () => {
  it('repeats on the chosen days of the week', () => {
    // 18 January 2027 is a Monday; 6 is Saturday and 0 Sunday.
    expect(repeatDays('2027-01-18', '2027-01-31', [6, 0])).toEqual([
      '2027-01-23',
      '2027-01-24',
      '2027-01-30',
      '2027-01-31',
    ]);
    expect(repeatDays('2027-01-18', '2027-01-20', [5])).toEqual([]);
  });

  it('shows a French film only in its own language', () => {
    expect(versionChoices('fr')).toEqual(['vo']);
    expect(versionChoices('en')).toEqual(['vostfr', 'vf', 'vo']);
    expect(versionFields('vostfr', 'en')).toEqual({ audioLanguage: 'en', subtitleLanguage: 'fr' });
    expect(versionFields('vf', 'en')).toEqual({ audioLanguage: 'fr', subtitleLanguage: null });
    expect(versionFields('vo', 'ko')).toEqual({ audioLanguage: 'ko', subtitleLanguage: null });
  });
});

describe('draft problems', () => {
  // 13:00 in Tunis on the day planned.
  const now = new Date('2027-01-20T12:00:00.000Z');
  const ready: ShowtimeDraft = {
    ...emptyDraft(DAY),
    filmId: 'film-1',
    screenId: 'screen-1',
    format: '2D',
    start: '20:00',
  };

  it('asks for the film, screen and start first', () => {
    expect(draftProblems(emptyDraft(DAY), DAY, now)).toEqual({
      filmId: 'planner.error.film',
      screenId: 'planner.error.screen',
      start: 'planner.error.start',
    });
    expect(draftProblems({ ...ready, format: '' }, DAY, now)).toEqual({
      format: 'planner.error.format',
    });
    expect(draftProblems(ready, DAY, now)).toEqual({});
  });

  it('refuses times that have passed', () => {
    expect(draftProblems({ ...ready, start: '12:30' }, DAY, now)).toEqual({
      start: 'planner.error.past',
    });
    expect(draftProblems({ ...ready, start: '25:00' }, DAY, now)).toEqual({
      start: 'planner.error.time',
    });
    expect(draftProblems({ ...ready, until: '2027-01-19' }, '2027-01-19', now)).toEqual({
      date: 'planner.error.pastDay',
    });
  });

  it('repeats for at most five weeks, on at least one day', () => {
    expect(draftProblems({ ...ready, until: '2027-01-19' }, DAY, now)).toEqual({
      until: 'planner.error.untilBefore',
    });
    expect(draftProblems({ ...ready, until: '2027-02-23' }, DAY, now)).toEqual({});
    expect(draftProblems({ ...ready, until: '2027-02-24' }, DAY, now)).toEqual({
      until: 'planner.error.untilFar',
    });
    // 20 and 21 January are a Wednesday and a Thursday.
    expect(draftProblems({ ...ready, until: '2027-01-21', weekdays: [1] }, DAY, now)).toEqual({
      weekdays: 'planner.error.days',
    });
  });
});
