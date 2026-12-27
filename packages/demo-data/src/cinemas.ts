/**
 * The 6 demo cinemas (docs/01 §8). Names are used as demo data only; screen counts, addresses and
 * prices are invented.
 */
import type { FilmFormat } from '@smart-cinema/shared';

import type { DemoCinema, DemoPrice, DemoScreen, LayoutSize } from './types';

/** Price lists in whole TND: [standard, couple] per format (docs/01 §8). */
const PRICE_LISTS = {
  pathe: { '2D': [14, 26], '3D': [17, 32], IMAX: [22, 42], '4DX': [25, 48] },
  jamil: { '2D': [10, 18], '3D': [12, 22] },
  small: { '2D': [8, 15] },
} as const satisfies Record<string, Partial<Record<FilmFormat, readonly [number, number]>>>;

function prices(list: keyof typeof PRICE_LISTS): DemoPrice[] {
  const entries = Object.entries(PRICE_LISTS[list]) as [FilmFormat, readonly [number, number]][];
  return entries.flatMap(([format, [standard, couple]]) => [
    { format, seatType: 'standard' as const, priceTnd: standard },
    { format, seatType: 'couple' as const, priceTnd: couple },
  ]);
}

/** A 3D screen also shows 2D; IMAX and 4DX screens show only their own format. */
const SCREEN_FORMATS: Record<FilmFormat, readonly FilmFormat[]> = {
  '2D': ['2D'],
  '3D': ['2D', '3D'],
  IMAX: ['IMAX'],
  '4DX': ['4DX'],
};

function screens(list: readonly (readonly [FilmFormat, LayoutSize])[]): DemoScreen[] {
  return list.map(([format, layout], index) => ({
    name: `Salle ${index + 1}`,
    formats: SCREEN_FORMATS[format],
    layout,
  }));
}

export const CINEMAS: readonly DemoCinema[] = [
  {
    slug: 'pathe-azur-city',
    name: 'Pathé Azur City',
    city: { fr: 'Ben Arous', ar: 'بن عروس', en: 'Ben Arous', de: 'Ben Arous' },
    address: 'Centre Azur City, Route de Naâssen, Ben Arous',
    phone: '+216 00 000 001',
    latitude: 36.7472,
    longitude: 10.2194,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([
      ['IMAX', 'xl'],
      ['4DX', '4dx'],
      ['3D', 'l'],
      ['3D', 'l'],
      ['2D', 'm'],
      ['2D', 'm'],
      ['2D', 'm'],
      ['2D', 's'],
    ]),
    prices: prices('pathe'),
  },
  {
    slug: 'pathe-tunis-city',
    name: 'Pathé Tunis City',
    city: { fr: 'Ariana', ar: 'أريانة', en: 'Ariana', de: 'Ariana' },
    address: 'Tunis City, Cebalat Ben Ammar, Ariana',
    phone: '+216 00 000 002',
    latitude: 36.9012,
    longitude: 10.1268,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([
      ['IMAX', 'xl'],
      ['3D', 'l'],
      ['3D', 'l'],
      ['2D', 'm'],
      ['2D', 'm'],
      ['2D', 's'],
      ['2D', 's'],
    ]),
    prices: prices('pathe'),
  },
  {
    slug: 'pathe-sousse',
    name: 'Pathé Sousse',
    city: { fr: 'Sousse', ar: 'سوسة', en: 'Sousse', de: 'Sousse' },
    address: 'Mall of Sousse, Route de Tunis, Sousse',
    phone: '+216 00 000 003',
    latitude: 35.8688,
    longitude: 10.5743,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([
      ['4DX', '4dx'],
      ['3D', 'l'],
      ['3D', 'm'],
      ['2D', 'm'],
      ['2D', 'm'],
      ['2D', 's'],
    ]),
    prices: prices('pathe'),
  },
  {
    slug: 'le-colisee',
    name: 'Le Colisée',
    city: { fr: 'Tunis', ar: 'تونس', en: 'Tunis', de: 'Tunis' },
    address: 'Avenue Habib Bourguiba, Tunis',
    phone: '+216 00 000 004',
    latitude: 36.7999,
    longitude: 10.1797,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([['2D', 'l']]),
    prices: prices('small'),
  },
  {
    slug: 'cine-jamil',
    name: 'Ciné Jamil',
    city: { fr: 'Tunis', ar: 'تونس', en: 'Tunis', de: 'Tunis' },
    address: 'El Menzah 6, Tunis',
    phone: '+216 00 000 005',
    latitude: 36.8466,
    longitude: 10.1708,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([
      ['3D', 'm'],
      ['2D', 's'],
    ]),
    prices: prices('jamil'),
  },
  {
    slug: 'cine-madart',
    name: 'Ciné Madart',
    city: { fr: 'Carthage', ar: 'قرطاج', en: 'Carthage', de: 'Karthago' },
    address: 'Carthage Dermech, Carthage',
    phone: '+216 00 000 006',
    latitude: 36.8528,
    longitude: 10.3233,
    preshowMinutes: 15,
    cleaningMinutes: 15,
    screens: screens([['2D', 's']]),
    prices: prices('small'),
  },
];
