/**
 * The audit log in words (docs/01 AD-11): the server records codes, the web app words them in the
 * interface language. `t` is the back office's; the site's keys are reached with `ns`.
 */
import type { AuditEntry, AuditValue, Locale } from '@smart-cinema/shared';
import type { TFunction } from 'i18next';

import { formatDay, formatNumber, formatPrice } from '../../../lib/format';
import { formatDayTime } from '../format';

type Translate = TFunction<'admin'>;

const text = (value: AuditValue | undefined) => (typeof value === 'string' ? value : '');
const amount = (value: AuditValue | undefined) => (typeof value === 'number' ? value : 0);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What happened, as a sentence: "Cancelled SC-7K4Q2M with a refund of 44 TND". */
export function describeEntry(entry: AuditEntry, locale: Locale, t: Translate): string {
  const { details } = entry;
  const day = (value: AuditValue | undefined) =>
    DATE.test(text(value))
      ? formatDay(text(value), locale, { day: 'numeric', month: 'short' })
      : '';
  const words = {
    subject: entry.subject,
    screen: text(details.screen),
    when: text(details.startsAt) ? formatDayTime(text(details.startsAt), locale) : '',
    from: day(details.from),
    to: day(details.to),
    time: text(details.time),
    version: formatNumber(amount(details.version), locale),
    refund: formatPrice(amount(details.refundTnd), locale),
    role: details.role ? t(`audit.role.${text(details.role)}`) : '',
  };
  switch (entry.action) {
    case 'showtime.bulk_created':
      return t('audit.did.showtimeBulkCreated', {
        ...words,
        count: amount(details.count),
        n: formatNumber(amount(details.count), locale),
      });
    case 'showtime.cancelled':
      return amount(details.count)
        ? t('audit.did.showtimeCancelled', {
            ...words,
            count: amount(details.count),
            n: formatNumber(amount(details.count), locale),
          })
        : t('audit.did.showtimeCancelledNone', words);
    case 'showtime.seats_blocked':
      return t('audit.did.seatsBlocked', {
        ...words,
        count: amount(details.seats),
        n: formatNumber(amount(details.seats), locale),
      });
    case 'layout.saved':
      return t('audit.did.layoutSaved', {
        ...words,
        count: amount(details.seats),
        n: formatNumber(amount(details.seats), locale),
      });
    default:
      return t(`audit.did.${ACTION_KEYS[entry.action]}`, words);
  }
}

const ACTION_KEYS: Record<AuditEntry['action'], string> = {
  'cinema.created': 'cinemaCreated',
  'cinema.updated': 'cinemaUpdated',
  'screen.created': 'screenCreated',
  'screen.updated': 'screenUpdated',
  'layout.saved': 'layoutSaved',
  'price_list.updated': 'pricesUpdated',
  'film.created': 'filmCreated',
  'film.updated': 'filmUpdated',
  'film.imported': 'filmImported',
  'showtime.created': 'showtimeCreated',
  'showtime.bulk_created': 'showtimeBulkCreated',
  'showtime.cancelled': 'showtimeCancelled',
  'showtime.seats_blocked': 'seatsBlocked',
  'booking.cancelled': 'bookingCancelled',
  'staff.invited': 'staffInvited',
  'staff.invitation_resent': 'invitationResent',
  'staff.disabled': 'staffDisabled',
  'staff.enabled': 'staffEnabled',
  'feedback.updated': 'feedbackUpdated',
};

/** Fields the log names in words; any other code shows as recorded. */
const FIELDS = new Set([
  'name',
  'citySlug',
  'address',
  'phone',
  'latitude',
  'longitude',
  'preshowMinutes',
  'cleaningMinutes',
  'isActive',
  'formats',
  'originalTitle',
  'originalLanguage',
  'year',
  'releaseDate',
  'runtimeMinutes',
  'ageRating',
  'genres',
  'people',
  'posterUrl',
  'backdropUrl',
  'trailerUrl',
  'isPublished',
  'status',
  'note',
]);

/** A field code in words: `cleaningMinutes` → "Cleaning", `price.3D.couple` → "3D · couple seat". */
export function fieldName(field: string, t: Translate): string {
  const price = /^price\.([^.]+)\.(standard|couple)$/.exec(field);
  if (price) {
    return t('audit.field.price', {
      format: price[1],
      seat: t(`seats.type.${price[2] ?? ''}`, { ns: 'translation' }),
    });
  }
  const text = /^(title|synopsis)(Fr|Ar|En|De)$/.exec(field);
  if (text) {
    return t(`audit.field.${text[1] ?? ''}`, { language: (text[2] ?? '').toUpperCase() });
  }
  return FIELDS.has(field) ? t(`audit.field.${field}`) : field;
}

const FEEDBACK_STATES = new Set(['new', 'acknowledged', 'resolved']);

/** A before or after value in words: "17 TND", "15 min", "Yes", "Resolved", "—". */
export function valueText(field: string, value: AuditValue, locale: Locale, t: Translate): string {
  if (value === null || value === '') return '—';
  if (typeof value === 'boolean') {
    if (field === 'isActive') return t(value ? 'status.active' : 'status.inactive');
    return t(value ? 'audit.value.yes' : 'audit.value.no');
  }
  if (typeof value === 'number') {
    if (field.startsWith('price.')) return formatPrice(value, locale);
    if (field.endsWith('Minutes')) return t('unit.minutes', { count: value });
    // A year reads without a thousands separator.
    return field === 'year' ? String(value) : formatNumber(value, locale);
  }
  if (field === 'status' && FEEDBACK_STATES.has(value)) return t(`feedback.state.${value}`);
  if (field === 'ageRating')
    return value === 'all' ? t('age.all', { ns: 'translation' }) : `${value}+`;
  if (field === 'releaseDate' && DATE.test(value)) {
    return formatDay(value, locale, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return value;
}

/** A row of the changes table. Long texts aren't kept: both sides are empty, so say it changed. */
export function changeRow(
  change: AuditEntry['changes'][number],
  locale: Locale,
  t: Translate,
): { field: string; before: string; after: string } {
  const field = fieldName(change.field, t);
  if (change.before === null && change.after === null) {
    return { field, before: '—', after: t('audit.value.changed') };
  }
  return {
    field,
    before: valueText(change.field, change.before, locale, t),
    after: valueText(change.field, change.after, locale, t),
  };
}
