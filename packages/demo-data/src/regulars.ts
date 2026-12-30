/**
 * The regulars: generated demo customers who book now and then, on top of the hand-written ones in
 * `customers.ts`, so there are about 40 demo customers with booking history and screening feedback
 * (docs/01 §8). Their bookings are real showtimes of the demo programme: the last 28 days (the
 * history the reports and the feedback inbox show) and the coming week.
 *
 * Everything is repeatable for a given day. One story runs through the feedback: for the last ten
 * days, Salle 3 at Pathé Azur City has had sound trouble, so the reports have something to flag.
 */
import type { FeedbackReason, Locale } from '@smart-cinema/shared';

import type { DemoBooking, DemoCustomer } from './customers';
import { LAYOUTS } from './layouts';
import { createRandom } from './random';
import { generateShowtimes } from './showtimes';
import { addDays } from './time';
import type { DemoShowtime } from './types';

/** Days of programme already played that the regulars' history covers. */
export const HISTORY_DAYS = 28;

const REGULAR_COUNT = 38;

const FIRST_NAMES = [
  'Amine',
  'Sarra',
  'Mehdi',
  'Rania',
  'Oussama',
  'Ines',
  'Khalil',
  'Mariem',
  'Skander',
  'Nour',
  'Wassim',
  'Emna',
  'Hamza',
  'Asma',
  'Bassem',
  'Lina',
  'Yassine',
  'Chaima',
  'Ghassen',
  'Malek',
  'Rami',
  'Eya',
  'Aymen',
  'Syrine',
  'Zied',
  'Olfa',
  'Anis',
  'Molka',
  'Habib',
  'Farah',
  'Seif',
  'Amira',
  'Nizar',
  'Rim',
  'Walid',
  'Hiba',
  'Fares',
  'Dalia',
];

const LAST_NAMES = [
  'Ben Salah',
  'Jaziri',
  'Bouzid',
  'Hammami',
  'Karray',
  'Ayadi',
  'Sassi',
  'Gharbi',
  'Mejri',
  'Chaouch',
  'Dridi',
  'Feki',
  'Kammoun',
  'Laabidi',
  'Masmoudi',
  'Nasri',
  'Riahi',
  'Sfar',
  'Tlili',
  'Zouari',
  'Belhadj',
  'Cherif',
  'Elloumi',
  'Fourati',
  'Guesmi',
  'Hachicha',
  'Jendoubi',
  'Ksouri',
  'Louati',
  'Mabrouk',
  'Mzali',
  'Ouertani',
  'Rekik',
  'Saidi',
  'Trabelsi',
  'Yahyaoui',
  'Zghal',
  'Abid',
];

/** Where the regulars live: the share of them for whom each cinema is the local one. */
const HOME_CINEMAS: readonly (readonly [string, number])[] = [
  ['pathe-azur-city', 0.32],
  ['pathe-tunis-city', 0.24],
  ['pathe-sousse', 0.18],
  ['cine-jamil', 0.1],
  ['le-colisee', 0.09],
  ['cine-madart', 0.07],
];

const PROBLEM_CINEMA = 'pathe-azur-city';
const PROBLEM_SCREEN = 'Salle 3';
const PROBLEM_DAYS = 10;

const PRAISE = [
  'Super séance, son et image parfaits.',
  'Très bonne soirée, merci !',
  'Great picture and comfy seats.',
  'Salle propre, personnel accueillant.',
  'Rien à redire, on reviendra.',
];

const COMPLAINTS: Partial<Record<FeedbackReason, readonly string[]>> = {
  sound: [
    'Le son grésillait pendant tout le film.',
    'Son beaucoup trop fort, les dialogues saturaient.',
    'Sound cut out twice during the film.',
    'Les enceintes de gauche ne marchaient pas.',
  ],
  picture: ['Image floue sur la moitié gauche.', 'The picture was too dark.'],
  noise: ['Des spectateurs ont parlé pendant tout le film.', 'Téléphones allumés partout.'],
  cleanliness: ['Pop-corn partout sous les sièges.', 'Toilettes sales.'],
  seat_comfort: ['Siège cassé, impossible de l’incliner.', 'Very cramped seats.'],
  temperature: ['Il faisait très froid dans la salle.', 'Trop chaud, la clim ne marchait pas.'],
  staff: ['Accueil peu aimable à la caisse.'],
  other: ['La séance a commencé avec 15 minutes de retard.'],
};

const NOTES = {
  sound: 'Technicien passé, enceintes de la salle vérifiées.',
  picture: 'Projecteur recalibré par le technicien.',
  noise: 'Rappel des consignes ajouté avant la séance.',
  cleanliness: 'Équipe de ménage prévenue, contrôle renforcé.',
  seat_comfort: 'Siège signalé et réparé.',
  temperature: 'Réglage de la climatisation revu.',
  staff: 'Échange avec l’équipe d’accueil.',
  other: 'Pris en compte.',
} as const satisfies Record<FeedbackReason, string>;

function weighted<T>(random: () => number, entries: readonly (readonly [T, number])[]): T {
  let r = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    r -= weight;
    if (r <= 0) return value;
  }
  const last = entries.at(-1);
  if (!last) throw new Error('No entries to pick from');
  return last[0];
}

function pick<T>(random: () => number, list: readonly T[]): T {
  const value = list[Math.floor(random() * list.length)];
  if (value === undefined) throw new Error('No values to pick from');
  return value;
}

function emailOf(first: string, last: string): string {
  const local = `${first}.${last}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll(' ', '');
  return `${local}@example.com`;
}

const TUNIS_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tunis',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function localTime(iso: string): string {
  return TUNIS_TIME.format(new Date(iso));
}

const LANGUAGES: readonly (readonly [Locale, number])[] = [
  ['fr', 0.7],
  ['ar', 0.15],
  ['en', 0.1],
  ['de', 0.05],
];

const SCORES: readonly (readonly [number, number])[] = [
  [5, 0.36],
  [4, 0.3],
  [3, 0.14],
  [2, 0.12],
  [1, 0.08],
];

const REASONS: readonly (readonly [FeedbackReason, number])[] = [
  ['noise', 0.22],
  ['temperature', 0.16],
  ['seat_comfort', 0.14],
  ['cleanliness', 0.14],
  ['sound', 0.1],
  ['picture', 0.08],
  ['staff', 0.08],
  ['other', 0.08],
];

/** Regulars by day: the mock builds them again on every start, and they depend only on the day. */
const regularsByDay = new Map<string, readonly DemoCustomer[]>();

/**
 * The regulars for a day: about 38 customers with 4 to 9 past bookings and a few coming up. The same
 * day gives the same customers, so the result is shared between callers: copy it before changing it.
 */
export function demoRegulars(today: string): readonly DemoCustomer[] {
  let regulars = regularsByDay.get(today);
  if (!regulars) {
    regulars = buildRegulars(today);
    if (regularsByDay.size >= 4) regularsByDay.clear();
    regularsByDay.set(today, regulars);
  }
  return regulars;
}

function buildRegulars(today: string): DemoCustomer[] {
  const random = createRandom(`regulars|${today}`);
  const past = generateShowtimes({
    startDate: addDays(today, -HISTORY_DAYS),
    days: HISTORY_DAYS,
    firstDay: -HISTORY_DAYS,
  });
  // Tomorrow to a week ahead: today's shows may already have started.
  const coming = generateShowtimes({ startDate: addDays(today, 1), days: 6, firstDay: 1 });
  const used = new Set<string>();
  const dayOf = (showtime: DemoShowtime) =>
    Math.round((Date.parse(showtime.date) - Date.parse(today)) / 86_400_000);

  // Each pool's showtimes by cinema, so a choice looks at one cinema's programme, not all of them.
  const byCinema = new Map<readonly DemoShowtime[], Map<string, DemoShowtime[]>>();
  const cinemaPool = (pool: readonly DemoShowtime[], cinema: string) => {
    let groups = byCinema.get(pool);
    if (!groups) {
      groups = new Map();
      for (const showtime of pool) {
        const group = groups.get(showtime.cinemaSlug) ?? [];
        group.push(showtime);
        groups.set(showtime.cinemaSlug, group);
      }
      byCinema.set(pool, groups);
    }
    return groups.get(cinema) ?? [];
  };

  const choose = (pool: readonly DemoShowtime[], home: string, problemFirst: boolean) => {
    const local = cinemaPool(pool, home).filter((s) => !used.has(s.id));
    const problem = local.filter(
      (s) => s.screenName === PROBLEM_SCREEN && dayOf(s) >= -PROBLEM_DAYS,
    );
    const from =
      problemFirst && problem.length > 0
        ? problem
        : random() < 0.8 && local.length > 0
          ? local
          : pool.filter((s) => !used.has(s.id));
    const showtime = from.length > 0 ? pick(random, from) : undefined;
    if (showtime) used.add(showtime.id);
    return showtime;
  };

  const booking = (key: string, showtime: DemoShowtime): DemoBooking => {
    const party = weighted(random, [
      [1, 0.2],
      [2, 0.5],
      [3, 0.15],
      [4, 0.15],
    ] as const);
    const hasCouple = LAYOUTS[showtime.layout].seats.some((seat) => seat.type === 'couple');
    const couple = party === 2 && hasCouple && random() < 0.25;
    return {
      key,
      film: showtime.filmSlug,
      cinema: showtime.cinemaSlug,
      screen: showtime.screenName,
      format: showtime.format,
      when: { day: dayOf(showtime), time: localTime(showtime.startsAt) },
      standardSeats: couple ? 0 : party,
      ...(couple ? { coupleSeats: 1 } : {}),
    };
  };

  const regulars: DemoCustomer[] = [];
  for (let index = 0; index < REGULAR_COUNT; index++) {
    const firstName = FIRST_NAMES[index % FIRST_NAMES.length] ?? 'Sami';
    const lastName = LAST_NAMES[(index * 7) % LAST_NAMES.length] ?? 'Ben Salah';
    const key = `regular-${String(index + 1).padStart(2, '0')}`;
    const home = weighted(random, HOME_CINEMAS);
    const bookings: DemoBooking[] = [];

    const pastCount = 4 + Math.floor(random() * 6);
    for (let n = 0; n < pastCount; n++) {
      const problemFirst = home === PROBLEM_CINEMA && random() < 0.35;
      const showtime = choose(past, home, problemFirst);
      if (!showtime) break;
      const entry = booking(`${key}-p${String(n)}`, showtime);
      const day = dayOf(showtime);
      const fate = random();
      if (fate < 0.05) {
        bookings.push({ ...entry, cancelled: { by: 'customer', day: day - 1 } });
        continue;
      }
      if (fate < 0.14) {
        bookings.push(entry); // Didn't come.
        continue;
      }
      const problem =
        showtime.cinemaSlug === PROBLEM_CINEMA &&
        showtime.screenName === PROBLEM_SCREEN &&
        day >= -PROBLEM_DAYS;
      if (!problem && random() > 0.55) {
        bookings.push({ ...entry, checkedIn: true });
        continue;
      }
      const soundTrouble = problem && random() < 0.75;
      const score = soundTrouble
        ? weighted(random, [
            [1, 0.3],
            [2, 0.45],
            [3, 0.25],
          ] as const)
        : weighted(random, SCORES);
      const reasons: FeedbackReason[] = [];
      if (soundTrouble) reasons.push('sound');
      else if (score <= 3) reasons.push(weighted(random, REASONS));
      if (score <= 2 && random() < 0.35) {
        const extra = weighted(random, REASONS);
        if (!reasons.includes(extra)) reasons.push(extra);
      }
      const main = reasons[0];
      const comment =
        random() < 0.6
          ? main
            ? pick(random, COMPLAINTS[main] ?? COMPLAINTS.other ?? [''])
            : pick(random, PRAISE)
          : undefined;
      // Older feedback has been looked at; the last few days' is still new.
      const age = -day;
      const handled =
        age > 4 && main && random() < 0.75
          ? { status: 'resolved' as const, note: NOTES[main] }
          : age > 2 && random() < 0.4
            ? { status: 'acknowledged' as const }
            : undefined;
      bookings.push({
        ...entry,
        checkedIn: true,
        feedback: {
          score,
          reasons,
          ...(comment ? { comment } : {}),
          ...(handled ? { handled } : {}),
        },
      });
    }

    const comingCount = weighted(random, [
      [0, 0.25],
      [1, 0.55],
      [2, 0.2],
    ] as const);
    for (let n = 0; n < comingCount; n++) {
      const showtime = choose(coming, home, false);
      if (showtime) bookings.push(booking(`${key}-u${String(n)}`, showtime));
    }

    regulars.push({
      key,
      firstName,
      lastName,
      email: emailOf(firstName, lastName),
      language: weighted(random, LANGUAGES),
      emailVerified: true,
      favouriteGenres: [],
      watchlist: [],
      ratings: [],
      bookings,
    });
  }
  return regulars;
}
