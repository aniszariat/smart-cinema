import type { AssistantCard, AssistantShowtime } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useLocale } from '../../app/language';
import { Badge } from '../../components/Badge';
import { buttonClass } from '../../components/buttonClass';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { RatingStars } from '../../components/RatingStars';
import { formatPrice } from '../../lib/format';
import { seatsHandoff } from '../booking/handoff';
import { showtimeWhen } from '../booking/when';
import { Poster } from '../browse/Poster';
import { ReasonLine } from '../recommendations/ReasonLine';
import { versionLabels } from '../browse/versions';

const cardClass =
  'grid grid-cols-[44px_minmax(0,1fr)] gap-3 rounded-control border border-border bg-bg p-3';
const infoClass = 'grid content-start gap-0.5 text-small';
const metaClass = 'flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted';

/**
 * Cards under a reply (docs/05 §B1), built by the server from what the tools found. Their buttons
 * only open pages; holding seats happens on the seat map.
 */
export function AssistantCards({
  cards,
  onOpen,
}: {
  cards: AssistantCard[];
  /** Called when a card's button leaves for another page: the panel closes. */
  onOpen: () => void;
}) {
  return (
    <ul className="mt-2.5 grid list-none gap-2 p-0">
      {cards.map((card) => (
        <li key={cardKey(card)}>
          {card.type === 'showtime' && <ShowtimeCard showtime={card.showtime} onOpen={onOpen} />}
          {card.type === 'seats' && <SeatsCard card={card} onOpen={onOpen} />}
          {card.type === 'film' && <FilmCard card={card} onOpen={onOpen} />}
          {card.type === 'booking' && <BookingCard card={card} onOpen={onOpen} />}
        </li>
      ))}
    </ul>
  );
}

function cardKey(card: AssistantCard): string {
  if (card.type === 'film') return `film-${card.film.id}`;
  if (card.type === 'seats') return `seats-${card.seats.map((seat) => seat.id).join('-')}`;
  if (card.type === 'booking') return `booking-${card.booking.id}`;
  return `showtime-${card.showtime.id}`;
}

function ShowtimeLine({ showtime }: { showtime: AssistantShowtime }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const version = versionLabels(showtime, t);
  return (
    <span className={metaClass}>
      <span className="num">{showtimeWhen(showtime.startsAt, lang)}</span>
      <Badge variant="solid">{showtime.format}</Badge>
      <Badge title={version.long}>{version.short}</Badge>
    </span>
  );
}

function ShowtimeCard({ showtime, onOpen }: { showtime: AssistantShowtime; onOpen: () => void }) {
  const { t } = useTranslation();
  const lang = useLocale();
  return (
    <div className={cardClass}>
      <Poster film={showtime.film} />
      <div className={infoClass}>
        <strong className="text-[0.9375rem]">{showtime.film.title}</strong>
        <span>{showtime.cinema.name}</span>
        <ShowtimeLine showtime={showtime} />
        <span>{t('showtime.from', { price: formatPrice(showtime.fromPriceTnd, lang) })}</span>
      </div>
      <Link
        to={`/${lang}/showtimes/${showtime.id}/seats`}
        onClick={onOpen}
        className={cx(buttonClass({ size: 'sm', block: true }), 'col-span-full')}
      >
        {t('assistant.choose')}
      </Link>
    </div>
  );
}

function SeatsCard({
  card,
  onOpen,
}: {
  card: Extract<AssistantCard, { type: 'seats' }>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const row = card.seats[0]?.label.replace(/\d+$/, '') ?? '';
  return (
    <div className={cardClass}>
      <span className="grid size-11 place-items-center rounded-control bg-seat-selected text-white">
        <Icon name="seat" />
      </span>
      <div className={infoClass}>
        <strong className="text-[0.9375rem]">
          {`\u2068${card.seats.map((seat) => seat.label).join(', ')}\u2069`}
        </strong>
        <span>
          {t('assistant.row', { row })} · {card.showtime.film.title}
        </span>
        <span className={metaClass}>
          <span className="num">{showtimeWhen(card.showtime.startsAt, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{card.showtime.cinema.name}</span>
        </span>
        <span className="num">{formatPrice(card.totalTnd, lang)}</span>
      </div>
      <Link
        to={`/${lang}/showtimes/${card.showtime.id}/seats`}
        state={seatsHandoff(card.seats.map((seat) => seat.id))}
        onClick={onOpen}
        className={cx(
          buttonClass({ variant: 'primary', size: 'sm', block: true }),
          'col-span-full',
        )}
      >
        {t('assistant.select')}
      </Link>
    </div>
  );
}

function FilmCard({
  card,
  onOpen,
}: {
  card: Extract<AssistantCard, { type: 'film' }>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { film } = card;
  return (
    <div className={cardClass}>
      <Poster film={film} />
      <div className={infoClass}>
        <strong className="text-[0.9375rem]">{film.title}</strong>
        <span className="text-muted">{film.year}</span>
        {film.rating && <RatingStars average={film.rating.average} count={film.rating.count} />}
        {card.reason && <ReasonLine reason={card.reason} className="mt-1" />}
      </div>
      <Link
        to={`/${lang}/films/${film.slug}`}
        onClick={onOpen}
        className={cx(buttonClass({ size: 'sm', block: true }), 'col-span-full')}
      >
        {t('assistant.showtimes')}
      </Link>
    </div>
  );
}

/** One of the customer's upcoming bookings (`get_my_bookings`, signed in only). */
function BookingCard({
  card,
  onOpen,
}: {
  card: Extract<AssistantCard, { type: 'booking' }>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { booking } = card;
  return (
    <div className={cardClass}>
      <Poster film={booking.film} />
      <div className={infoClass}>
        <strong className="text-[0.9375rem]">{booking.film.title}</strong>
        <span>
          {booking.cinema.name} · {booking.screen}
        </span>
        <span className={metaClass}>
          <span className="num">{showtimeWhen(booking.startsAt, lang)}</span>
          <span>
            · <bdi>{booking.seats.join(', ')}</bdi>
          </span>
        </span>
        <span dir="ltr" className="justify-self-start text-muted">
          {booking.reference}
        </span>
      </div>
      <Link
        to={`/${lang}/bookings/${booking.id}`}
        onClick={onOpen}
        className={cx(buttonClass({ size: 'sm', block: true }), 'col-span-full')}
      >
        {t('tickets.show')}
      </Link>
    </div>
  );
}
