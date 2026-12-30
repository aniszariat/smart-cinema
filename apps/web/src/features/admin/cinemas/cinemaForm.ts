import type { AdminCinema, CinemaInput } from '@smart-cinema/shared';

import type { Rule } from '../../auth/formRules';
import { decimalBetween, parseDecimal, required, requiredText, wholeBetween } from '../form';

export type CinemaKey = keyof CinemaInput;
export type CinemaValues = Record<CinemaKey, string | boolean>;

/** The cinema form's rules (docs/01 AD-01), the same limits as `cinemaInputSchema`. */
export const CINEMA_RULES: Record<CinemaKey, Rule> = {
  name: requiredText(80),
  citySlug: required,
  address: requiredText(200),
  phone: requiredText(30),
  latitude: decimalBetween(-90, 90, 'cinema.error.latitude'),
  longitude: decimalBetween(-180, 180, 'cinema.error.longitude'),
  preshowMinutes: wholeBetween(0, 60, 'cinema.error.preshow'),
  cleaningMinutes: wholeBetween(0, 120, 'cinema.error.cleaning'),
  isActive: () => null,
};

/**
 * The form's values: a cinema's, or a new one's with 15 minutes each side of the film (AD-01). A
 * new cinema starts turned off: customers see it once its screens and prices are ready.
 */
export function cinemaValues(cinema?: AdminCinema, citySlug = ''): CinemaValues {
  return {
    name: cinema?.name ?? '',
    citySlug: cinema?.city.slug ?? citySlug,
    address: cinema?.address ?? '',
    phone: cinema?.phone ?? '',
    latitude: cinema ? String(cinema.latitude) : '',
    longitude: cinema ? String(cinema.longitude) : '',
    preshowMinutes: String(cinema?.preshowMinutes ?? 15),
    cleaningMinutes: String(cinema?.cleaningMinutes ?? 15),
    isActive: cinema?.isActive ?? false,
  };
}

const str = (value: string | boolean) => (typeof value === 'string' ? value.trim() : '');

/** Checked values, as the API takes them. */
export function cinemaInput(values: CinemaValues): CinemaInput {
  return {
    name: str(values.name),
    citySlug: str(values.citySlug),
    address: str(values.address),
    phone: str(values.phone),
    latitude: parseDecimal(str(values.latitude)),
    longitude: parseDecimal(str(values.longitude)),
    preshowMinutes: parseDecimal(str(values.preshowMinutes)),
    cleaningMinutes: parseDecimal(str(values.cleaningMinutes)),
    isActive: values.isActive === true,
  };
}
