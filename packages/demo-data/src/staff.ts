/**
 * Demo staff (docs/01 §8): the super admin, a manager for each cinema and the door staff, as in the
 * approved D3 prototype. The mock API creates them in the frontend phases and the database seed in
 * phase B1. They use the demo password, public on purpose: these accounts exist only in development
 * and demo databases, never in production.
 *
 * Emails use the reserved `.example` domain, so nothing can ever be delivered to a real address.
 */
import type { Locale } from '@smart-cinema/shared';

import { DEMO_CUSTOMER_PASSWORD } from './customers';

/** The password of every demo staff account that has accepted its invitation. */
export const DEMO_STAFF_PASSWORD = DEMO_CUSTOMER_PASSWORD;

export type DemoStaffRole = 'super_admin' | 'cinema_manager' | 'door_staff';

export interface DemoStaff {
  /** Stable key for the account's id. */
  key: string;
  firstName: string;
  lastName: string;
  email: string;
  role: DemoStaffRole;
  /** Cinema slug; null for the super admin. */
  cinema: string | null;
  language: Locale;
  /** Turned off: can't sign in any more. */
  disabled?: boolean;
  /**
   * Still waiting for a password: the invitation was sent this many days before today, at this
   * local time (HH:MM). Invitations last 72 hours, so an old one has expired.
   */
  invited?: { daysAgo: number; time: string };
  /** Who sent the invitation or created the account (a staff key). */
  invitedBy?: string;
}

const email = (first: string, last: string) =>
  `${first}.${last}`.toLowerCase().replaceAll(' ', '').normalize('NFD').replace(/\p{M}/gu, '') +
  '@smartcinema.example';

function person(
  key: string,
  firstName: string,
  lastName: string,
  role: DemoStaffRole,
  cinema: string | null,
  extra: Partial<DemoStaff> = {},
): DemoStaff {
  return {
    key,
    firstName,
    lastName,
    email: email(firstName, lastName),
    role,
    cinema,
    language: 'fr',
    ...extra,
  };
}

export const DEMO_STAFF: readonly DemoStaff[] = [
  person('sami', 'Sami', 'Haddad', 'super_admin', null, { language: 'en' }),

  person('ines', 'Ines', 'Gharbi', 'cinema_manager', 'pathe-azur-city', { invitedBy: 'sami' }),
  person('mourad', 'Mourad', 'Ben Ali', 'cinema_manager', 'pathe-tunis-city', {
    invitedBy: 'sami',
  }),
  person('nadia', 'Nadia', 'Chebbi', 'cinema_manager', 'pathe-sousse', { invitedBy: 'sami' }),
  person('hatem', 'Hatem', 'Jlassi', 'cinema_manager', 'le-colisee', { invitedBy: 'sami' }),
  person('olfa', 'Olfa', 'Mabrouk', 'cinema_manager', 'cine-jamil', {
    language: 'ar',
    invitedBy: 'sami',
  }),
  person('tarek', 'Tarek', 'Bouaziz', 'cinema_manager', 'cine-madart', { invitedBy: 'sami' }),

  person('walid', 'Walid', 'Mejri', 'door_staff', 'pathe-azur-city', { invitedBy: 'ines' }),
  person('salma', 'Salma', 'Gharsallah', 'door_staff', 'pathe-azur-city', { invitedBy: 'ines' }),
  person('youssef', 'Youssef', 'Ayari', 'door_staff', 'pathe-azur-city', { invitedBy: 'ines' }),
  person('hana', 'Hana', 'Bouzid', 'door_staff', 'pathe-azur-city', { invitedBy: 'ines' }),
  person('firas', 'Firas', 'Dridi', 'door_staff', 'pathe-azur-city', {
    disabled: true,
    invitedBy: 'ines',
  }),
  person('rim', 'Rim', 'Jebali', 'door_staff', 'pathe-azur-city', {
    invited: { daysAgo: 1, time: '10:15' },
    invitedBy: 'ines',
  }),
  person('aziz', 'Aziz', 'Chaabane', 'door_staff', 'pathe-azur-city', {
    invited: { daysAgo: 6, time: '09:30' },
    invitedBy: 'ines',
  }),
  person('sarra', 'Sarra', 'Khemiri', 'door_staff', 'pathe-tunis-city', { invitedBy: 'mourad' }),
  person('bilel', 'Bilel', 'Toumi', 'door_staff', 'pathe-tunis-city', { invitedBy: 'mourad' }),
  person('hela', 'Hela', 'Mansouri', 'door_staff', 'pathe-sousse', { invitedBy: 'nadia' }),
  person('anis', 'Anis', 'Ferjani', 'door_staff', 'pathe-sousse', { invitedBy: 'nadia' }),
  person('mounir', 'Mounir', 'Saadi', 'door_staff', 'le-colisee', { invitedBy: 'hatem' }),
  person('dorra', 'Dorra', 'Hamdi', 'door_staff', 'cine-jamil', {
    language: 'ar',
    invitedBy: 'olfa',
  }),
  person('fedi', 'Fedi', 'Lahmar', 'door_staff', 'cine-madart', { invitedBy: 'tarek' }),
];
