/**
 * Scripted assistant for the mock API. The real assistant (phase B2) asks an AI model, which calls
 * read-only tools; this script recognises a few requests in the 4 languages and answers them from
 * the same demo data, with real showtime, seat, film and booking cards (docs/05 §B1, §B7). Signed-in
 * customers can also ask for their bookings and personal recommendations (§B3).
 *
 * The reply texts are mock server output, like the model's replies, not interface text.
 */
import { addDays } from '@smart-cinema/demo-data';
import { normalizeForSearch, TIME_ZONE } from '@smart-cinema/shared';
import type {
  AssistantCard,
  AssistantMessage,
  AssistantShowtime,
  FilmSummary,
  Locale,
  RecommendationReason,
} from '@smart-cinema/shared';

import type { MockFilm, MockSeat, MockShowtime } from './catalogue';

export interface ScriptContext {
  locale: Locale;
  /** Today in Africa/Tunis (YYYY-MM-DD). */
  today: string;
  /** Showtimes that haven't started, in start order. */
  upcoming: MockShowtime[];
  films: MockFilm[];
  almostFull(showtime: MockShowtime): boolean;
  showtimeCard(showtime: MockShowtime): AssistantShowtime;
  filmCard(film: MockFilm): FilmSummary;
  bestSeats(
    showtime: MockShowtime,
    partySize: number,
  ): { seats: MockSeat[]; totalTnd: number } | null;
  /** The customer's upcoming bookings, soonest first (`get_my_bookings`); null for a guest. */
  myBookings: (() => AssistantBooking[]) | null;
  /** Personal picks for a customer, popular films for a guest (`get_recommendations`). */
  recommendations(): { film: FilmSummary; reason: RecommendationReason }[];
}

export type AssistantBooking = Extract<AssistantCard, { type: 'booking' }>['booking'];

type TextKey =
  | 'funny'
  | 'funnyTomorrow'
  | 'imax'
  | 'imaxNext'
  | 'kids'
  | 'seats'
  | 'film'
  | 'none'
  | 'fallback'
  | 'booking'
  | 'noBookings'
  | 'bookingsGuest'
  | 'picks'
  | 'popular';

const TEXT: Record<Locale, Record<TextKey, string>> = {
  en: {
    funny: 'Here are three comedies tonight with seats still free:',
    funnyTomorrow: 'No more comedies tonight. Here’s what’s on tomorrow evening:',
    imax: 'IMAX this weekend:',
    imaxNext: 'No more IMAX shows this weekend. Here is next weekend:',
    kids: 'Family films on Saturday:',
    seats: '{seats} are side by side in the middle of row {row}, {price} in total.',
    film: 'Here is what I found:',
    none: 'I couldn’t find a matching showtime. Try another day.',
    fallback: 'I can help with films, showtimes and seats. Try one of the suggestions below.',
    booking: 'Your next booking: {film}, {when} at {cinema}.',
    noBookings: 'You have no upcoming bookings. Shall I find something for tonight?',
    bookingsGuest:
      'Sign in and I can show your bookings. Meanwhile, I can find films, showtimes and seats.',
    picks: 'Here are films picked for you, with the reason for each:',
    popular: 'Popular this week:',
  },
  fr: {
    funny: 'Voici trois comédies ce soir avec des places libres :',
    funnyTomorrow: 'Plus de comédie ce soir. Voici demain soir :',
    imax: 'En IMAX ce week-end :',
    imaxNext: 'Plus de séance IMAX ce week-end. Voici le week-end prochain :',
    kids: 'Films pour toute la famille samedi :',
    seats: '{seats} sont côte à côte au milieu du rang {row}, {price} au total.',
    film: 'Voici ce que j’ai trouvé :',
    none: 'Je n’ai pas trouvé de séance correspondante. Essayez un autre jour.',
    fallback:
      'Je peux vous aider pour les films, les séances et les places. Essayez une des suggestions ci-dessous.',
    booking: 'Votre prochaine réservation : {film}, {when} à {cinema}.',
    noBookings:
      'Vous n’avez aucune réservation à venir. Je vous trouve quelque chose pour ce soir ?',
    bookingsGuest:
      'Connectez-vous et je pourrai afficher vos réservations. En attendant, je peux trouver des films, des séances et des places.',
    picks: 'Voici des films choisis pour vous, avec la raison de chaque choix :',
    popular: 'Populaires cette semaine :',
  },
  ar: {
    funny: 'إليك ثلاث كوميديات الليلة فيها مقاعد متاحة:',
    funnyTomorrow: 'لا مزيد من الكوميديا الليلة. إليك عروض مساء الغد:',
    imax: 'بتقنية IMAX في نهاية الأسبوع:',
    imaxNext: 'لا توجد عروض IMAX أخرى في نهاية هذا الأسبوع. إليك عروض نهاية الأسبوع القادم:',
    kids: 'أفلام عائلية يوم السبت:',
    seats: 'المقاعد {seats} متجاورة في وسط الصف {row}، بمجموع {price}.',
    film: 'إليك ما وجدته:',
    none: 'لم أجد عرضاً مطابقاً. جرّب يوماً آخر.',
    fallback: 'يمكنني المساعدة في الأفلام والمواعيد والمقاعد. جرّب أحد الاقتراحات أدناه.',
    booking: 'حجزك القادم: {film}، {when} في {cinema}.',
    noBookings: 'ليست لديك حجوزات قادمة. هل أبحث لك عن شيء لهذه الليلة؟',
    bookingsGuest:
      'سجّل الدخول وسأعرض لك حجوزاتك. في الأثناء، يمكنني إيجاد الأفلام والعروض والمقاعد.',
    picks: 'إليك أفلاماً مختارة لك، مع سبب كل اختيار:',
    popular: 'الأكثر رواجاً هذا الأسبوع:',
  },
  de: {
    funny: 'Drei Komödien heute Abend mit freien Plätzen:',
    funnyTomorrow: 'Heute Abend keine Komödie mehr. Morgen Abend läuft:',
    imax: 'IMAX am Wochenende:',
    imaxNext:
      'An diesem Wochenende gibt es keine IMAX-Vorstellung mehr. Hier ist das nächste Wochenende:',
    kids: 'Familienfilme am Samstag:',
    seats: '{seats} liegen nebeneinander in der Mitte von Reihe {row}, zusammen {price}.',
    film: 'Das habe ich gefunden:',
    none: 'Ich habe keine passende Vorstellung gefunden. Versuchen Sie einen anderen Tag.',
    fallback:
      'Ich helfe bei Filmen, Vorstellungen und Plätzen. Versuchen Sie einen der Vorschläge unten.',
    booking: 'Ihre nächste Buchung: {film}, {when} im {cinema}.',
    noBookings: 'Sie haben keine anstehenden Buchungen. Soll ich etwas für heute Abend suchen?',
    bookingsGuest:
      'Melden Sie sich an, dann zeige ich Ihnen Ihre Buchungen. Bis dahin finde ich Filme, Vorstellungen und Plätze.',
    picks: 'Hier sind Filme für Sie, jeweils mit dem Grund:',
    popular: 'Beliebt diese Woche:',
  },
};

const CURRENCY: Record<Locale, string> = { fr: 'DT', ar: 'د.ت', en: 'TND', de: 'TND' };

const INTL_LOCALE: Record<Locale, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-GB', de: 'de-DE' };

/** "Thursday 31 December, 19:00" in Africa/Tunis, Latin digits. */
function when(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
  }).format(new Date(iso));
}

const INTENTS = {
  bookings: /(booking|ticket|reserv|billet|buchung|حجز|حجوز|تذكر|تذاكر)/,
  recommend: /(recommend|suggest|recommand|conseil|empfehl|empfiehl|vorschlag|اقترح|انصح|رشح|توصي)/,
  imax: /imax|4dx/,
  kids: /(kid|child|famil|enfant|kinder|طفل|اطفال|أطفال|عائل)/,
  seats: /(seat|place|siege|sitz|platz|mitte|milieu|middle|centre|center|مقعد|مقاعد|وسط)/,
  funny: /(funny|comed|drole|comique|rire|lustig|komod|witzig|مضحك|كوميد|ضحك)/,
};

type Search = { key: TextKey; showtimes: MockShowtime[] } | null;

function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Up to n showtimes, soonest first, with different films (and cinemas where possible). */
function pickDistinct(list: MockShowtime[], n: number): MockShowtime[] {
  const out: MockShowtime[] = [];
  const films = new Set<MockFilm>();
  const cinemas = new Set<string>();
  for (const showtime of list) {
    if (out.length === n) break;
    if (films.has(showtime.film) || cinemas.has(showtime.cinema.id)) continue;
    out.push(showtime);
    films.add(showtime.film);
    cinemas.add(showtime.cinema.id);
  }
  for (const showtime of list) {
    if (out.length === n) break;
    if (out.includes(showtime) || films.has(showtime.film)) continue;
    out.push(showtime);
    films.add(showtime.film);
  }
  return out.sort((a, b) => a.startsAtMs - b.startsAtMs);
}

function searchFunny(ctx: ScriptContext): Search {
  const comedy = (s: MockShowtime) =>
    s.film.genres.some((g) => g.slug === 'comedy') && !ctx.almostFull(s);
  const tonight = ctx.upcoming.filter(
    (s) => s.date === ctx.today && s.localStart >= 17 * 60 && comedy(s),
  );
  if (tonight.length) return { key: 'funny', showtimes: pickDistinct(tonight, 3) };
  const tomorrow = addDays(ctx.today, 1);
  const next = ctx.upcoming.filter(
    (s) => s.date === tomorrow && s.localStart >= 18 * 60 && comedy(s),
  );
  return next.length ? { key: 'funnyTomorrow', showtimes: pickDistinct(next, 3) } : null;
}

function searchImax(ctx: ScriptContext): Search {
  const day = weekday(ctx.today);
  // Saturday and Sunday of this weekend; on a Sunday, only today is left.
  const thisWeekend =
    day === 0 ? [ctx.today] : [addDays(ctx.today, 6 - day), addDays(ctx.today, 7 - day)];
  const nextWeekend = (day === 0 ? [6, 7] : [13 - day, 14 - day]).map((d) => addDays(ctx.today, d));
  const imax = (dates: string[]) =>
    ctx.upcoming.filter((s) => s.format === 'IMAX' && dates.includes(s.date));
  const now = imax(thisWeekend);
  if (now.length) return { key: 'imax', showtimes: pickDistinct(now, 3) };
  const later = imax(nextWeekend);
  return later.length ? { key: 'imaxNext', showtimes: pickDistinct(later, 3) } : null;
}

function searchKids(ctx: ScriptContext): Search {
  const day = weekday(ctx.today);
  const saturday = addDays(ctx.today, (6 - day + 7) % 7);
  const family = ctx.upcoming.filter(
    (s) =>
      s.date === saturday &&
      s.film.genres.some((g) => g.slug === 'animation' || g.slug === 'family'),
  );
  return family.length ? { key: 'kids', showtimes: pickDistinct(family, 3) } : null;
}

function showtimeSearch(text: string, ctx: ScriptContext): Search | undefined {
  if (INTENTS.imax.test(text)) return searchImax(ctx);
  if (INTENTS.kids.test(text)) return searchKids(ctx);
  if (INTENTS.funny.test(text)) return searchFunny(ctx);
  return undefined;
}

function mentionedFilms(text: string, ctx: ScriptContext): MockFilm[] {
  return ctx.films.filter((film) => {
    const title = normalizeForSearch(film.demo.originalTitle);
    return title.length >= 4 && text.includes(title);
  });
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

export function scriptedReply(
  messages: AssistantMessage[],
  ctx: ScriptContext,
): { reply: string; cards: AssistantCard[] } {
  const text = TEXT[ctx.locale];
  const userTexts = messages
    .filter((m) => m.role === 'user')
    .map((m) => normalizeForSearch(m.content));
  const last = userTexts.at(-1) ?? '';
  const films = mentionedFilms(last, ctx);

  if (INTENTS.bookings.test(last)) {
    if (!ctx.myBookings) return { reply: text.bookingsGuest, cards: [] };
    const bookings = ctx.myBookings().slice(0, 5);
    const [next] = bookings;
    if (!next) return { reply: text.noBookings, cards: [] };
    return {
      reply: fill(text.booking, {
        film: next.film.title,
        when: when(next.startsAt, ctx.locale),
        cinema: next.cinema.name,
      }),
      cards: bookings.map((booking) => ({ type: 'booking', booking })),
    };
  }

  if (INTENTS.recommend.test(last)) {
    const picks = ctx.recommendations().slice(0, 3);
    return {
      reply: ctx.myBookings ? text.picks : text.popular,
      cards: picks.map(({ film, reason }) => ({ type: 'film', film, reason })),
    };
  }

  if (INTENTS.seats.test(last)) {
    const partySize = Math.min(10, Number(/\b(10|[1-9])\b/.exec(last)?.[1] ?? 2));
    // The showtimes being discussed: a film named now, else the results of the last search, in
    // order; the first one with a good block of seats is suggested.
    let candidates = films.length
      ? ctx.upcoming.filter((s) => films.includes(s.film) && !ctx.almostFull(s))
      : [];
    for (const earlier of userTexts.slice(0, -1).reverse()) {
      if (candidates.length) break;
      candidates = showtimeSearch(earlier, ctx)?.showtimes ?? [];
    }
    if (!candidates.length) candidates = searchFunny(ctx)?.showtimes ?? [];
    let showtime: MockShowtime | undefined;
    let best: ReturnType<ScriptContext['bestSeats']> = null;
    for (const candidate of candidates) {
      best = ctx.bestSeats(candidate, partySize);
      if (best) {
        showtime = candidate;
        break;
      }
    }
    if (!showtime || !best) return { reply: text.none, cards: [] };
    const labels = best.seats.map((seat) => `${seat.row}${String(seat.number)}`);
    const separator = ctx.locale === 'ar' ? '، ' : ', ';
    return {
      reply: fill(text.seats, {
        seats: labels.join(separator),
        row: best.seats[0]?.row ?? '',
        price: `${String(best.totalTnd)}\u00A0${CURRENCY[ctx.locale]}`,
      }),
      cards: [
        {
          type: 'seats',
          showtime: ctx.showtimeCard(showtime),
          seats: best.seats.map((seat, i) => ({ id: seat.id, label: labels[i] ?? '' })),
          peopleCount: best.seats.reduce((n, seat) => n + seat.capacity, 0),
          totalTnd: best.totalTnd,
        },
      ],
    };
  }

  const search = showtimeSearch(last, ctx);
  if (search !== undefined) {
    if (!search) return { reply: text.none, cards: [] };
    return {
      reply: text[search.key],
      cards: search.showtimes.map((s) => ({ type: 'showtime', showtime: ctx.showtimeCard(s) })),
    };
  }

  if (films.length) {
    return {
      reply: text.film,
      cards: films.slice(0, 3).map((film) => ({ type: 'film', film: ctx.filmCard(film) })),
    };
  }

  return { reply: text.fallback, cards: [] };
}
