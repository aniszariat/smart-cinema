import type { AuditEntry } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import i18n from '../../../i18n';
import { ADMIN_NS } from '../i18n';
import { changeRow, describeEntry, fieldName, valueText } from './words';

const t = i18n.getFixedT('en', ADMIN_NS);
const NBSP = '\u00A0';

function entry(action: AuditEntry['action'], details: AuditEntry['details'] = {}): AuditEntry {
  return {
    id: '1',
    createdAt: '2026-12-30T09:00:00.000Z',
    actor: { id: '00000000-0000-4000-8000-000000000001', name: 'Sami Haddad', role: 'super_admin' },
    action,
    entityType: 'showtime',
    entityId: '00000000-0000-4000-8000-000000000002',
    cinema: null,
    subject: 'Dune: Part Two',
    details,
    changes: [],
  };
}

describe('audit log wording', () => {
  it('words each action with its details', () => {
    expect(
      describeEntry(
        { ...entry('booking.cancelled', { refundTnd: 44 }), subject: 'SC-7K4Q2M' },
        'en',
        t,
      ),
    ).toBe(`Cancelled SC-7K4Q2M with a refund of 44${NBSP}TND`);
    expect(
      describeEntry(
        entry('showtime.bulk_created', {
          screen: 'Salle 1',
          count: 7,
          from: '2026-12-30',
          to: '2027-01-05',
          time: '21:00',
        }),
        'en',
        t,
      ),
    ).toBe('Added 7 showtimes of Dune: Part Two, Salle 1, 30 Dec to 5 Jan at 21:00');
    // 20:30 in Tunis is 19:30 UTC.
    const show = { screen: 'Salle 8', startsAt: '2026-12-30T19:30:00.000Z' };
    expect(
      describeEntry(entry('showtime.cancelled', { ...show, count: 1, refundTnd: 28 }), 'en', t),
    ).toBe(`Cancelled Dune: Part Two, Salle 8, 30 Dec 20:30 · 1 booking refunded (28${NBSP}TND)`);
    expect(
      describeEntry(entry('showtime.cancelled', { ...show, count: 0, refundTnd: 0 }), 'en', t),
    ).toBe('Cancelled Dune: Part Two, Salle 8, 30 Dec 20:30 · no bookings to refund');
    expect(
      describeEntry(
        { ...entry('staff.invited', { role: 'door_staff' }), subject: 'Rim Jebali' },
        'en',
        t,
      ),
    ).toBe('Invited Rim Jebali as door staff');
  });

  it('names fields, prices and translated texts', () => {
    expect(fieldName('price.3D.couple', t)).toBe('3D · couple seat');
    expect(fieldName('synopsisDe', t)).toBe('Synopsis (DE)');
    expect(fieldName('cleaningMinutes', t)).toBe('Cleaning');
    expect(fieldName('somethingNew', t)).toBe('somethingNew');
  });

  it('words values by field', () => {
    expect(valueText('price.3D.standard', 17, 'en', t)).toBe(`17${NBSP}TND`);
    expect(valueText('cleaningMinutes', 20, 'en', t)).toBe('20 min');
    expect(valueText('isActive', false, 'en', t)).toBe('Inactive');
    expect(valueText('isPublished', true, 'en', t)).toBe('Yes');
    expect(valueText('status', 'resolved', 'en', t)).toBe('Resolved');
    expect(valueText('ageRating', '12', 'en', t)).toBe('12+');
    expect(valueText('year', 2024, 'en', t)).toBe('2024');
    expect(valueText('note', null, 'en', t)).toBe('—');
    // A synopsis isn't kept, only that it changed.
    expect(changeRow({ field: 'synopsisFr', before: null, after: null }, 'en', t)).toEqual({
      field: 'Synopsis (FR)',
      before: '—',
      after: 'Changed (the text isn’t kept)',
    });
  });
});
