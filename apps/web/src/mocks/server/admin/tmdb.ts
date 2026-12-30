/**
 * A fake TMDB for the mock API (docs/02 §9: outside services are replaced by fakes). A handful of
 * films with their real titles, years, directors and cast, and short synopses written for this
 * project; no images, so no copyrighted posters are stored. `catalogue` links an entry to the demo
 * film it is, so the import screen shows it as already in the catalogue.
 */
import type { LocalizedText } from '@smart-cinema/shared';

export interface FakeTmdbFilm {
  tmdbId: number;
  title: string;
  originalTitle: string;
  originalLanguage: string;
  year: number;
  releaseDate: string;
  runtimeMinutes: number;
  /** Catalogue genre slugs. */
  genres: string[];
  directors: string[];
  cast: { name: string; character: string }[];
  /** Empty where TMDB has no text in that language. */
  titles: LocalizedText;
  synopses: LocalizedText;
  /** Slug of the demo film this entry is. */
  catalogue?: string;
}

const none = { fr: '', ar: '', en: '', de: '' };

function film(entry: Omit<FakeTmdbFilm, 'titles'> & { titles?: Partial<LocalizedText> }) {
  return {
    ...entry,
    titles: { ...none, en: entry.title, ...entry.titles },
  } satisfies FakeTmdbFilm;
}

export const FAKE_TMDB: readonly FakeTmdbFilm[] = [
  film({
    tmdbId: 414906,
    title: 'The Batman',
    originalTitle: 'The Batman',
    originalLanguage: 'en',
    year: 2022,
    releaseDate: '2022-03-02',
    runtimeMinutes: 176,
    genres: ['crime', 'mystery', 'thriller'],
    directors: ['Matt Reeves'],
    cast: [
      { name: 'Robert Pattinson', character: 'Bruce Wayne' },
      { name: 'Zoë Kravitz', character: 'Selina Kyle' },
      { name: 'Paul Dano', character: 'Edward Nashton' },
    ],
    titles: { fr: 'The Batman', de: 'The Batman' },
    synopses: {
      ...none,
      en: 'In his second year fighting crime, Batman follows a killer’s trail through the corruption of Gotham City.',
      fr: 'Dans sa deuxième année de lutte contre le crime, Batman suit la piste d’un tueur à travers la corruption de Gotham.',
      de: 'In seinem zweiten Jahr als Verbrechensbekämpfer folgt Batman der Spur eines Mörders durch das korrupte Gotham.',
    },
  }),
  film({
    tmdbId: 155,
    title: 'The Dark Knight',
    originalTitle: 'The Dark Knight',
    originalLanguage: 'en',
    year: 2008,
    releaseDate: '2008-07-16',
    runtimeMinutes: 152,
    genres: ['action', 'crime'],
    directors: ['Christopher Nolan'],
    cast: [
      { name: 'Christian Bale', character: 'Bruce Wayne' },
      { name: 'Heath Ledger', character: 'Joker' },
      { name: 'Aaron Eckhart', character: 'Harvey Dent' },
    ],
    titles: { fr: 'The Dark Knight : Le Chevalier noir', de: 'The Dark Knight' },
    synopses: {
      ...none,
      en: 'Batman faces the Joker, a criminal who wants to plunge Gotham into chaos.',
      fr: 'Batman affronte le Joker, un criminel décidé à plonger Gotham dans le chaos.',
      de: 'Batman tritt gegen den Joker an, der Gotham ins Chaos stürzen will.',
    },
    catalogue: 'the-dark-knight-2008',
  }),
  film({
    tmdbId: 272,
    title: 'Batman Begins',
    originalTitle: 'Batman Begins',
    originalLanguage: 'en',
    year: 2005,
    releaseDate: '2005-06-10',
    runtimeMinutes: 140,
    genres: ['action', 'crime'],
    directors: ['Christopher Nolan'],
    cast: [
      { name: 'Christian Bale', character: 'Bruce Wayne' },
      { name: 'Michael Caine', character: 'Alfred' },
      { name: 'Liam Neeson', character: 'Ducard' },
    ],
    titles: { fr: 'Batman Begins' },
    synopses: {
      ...none,
      en: 'Bruce Wayne returns to Gotham and becomes the masked hero the city needs.',
      fr: 'Bruce Wayne revient à Gotham et devient le héros masqué dont la ville a besoin.',
    },
  }),
  film({
    tmdbId: 268,
    title: 'Batman',
    originalTitle: 'Batman',
    originalLanguage: 'en',
    year: 1989,
    releaseDate: '1989-06-21',
    runtimeMinutes: 126,
    genres: ['action', 'fantasy'],
    directors: ['Tim Burton'],
    cast: [
      { name: 'Michael Keaton', character: 'Bruce Wayne' },
      { name: 'Jack Nicholson', character: 'Joker' },
      { name: 'Kim Basinger', character: 'Vicki Vale' },
    ],
    synopses: {
      ...none,
      en: 'Gotham’s new vigilante crosses paths with a gangster turned into the Joker.',
    },
  }),
  film({
    tmdbId: 324849,
    title: 'The Lego Batman Movie',
    originalTitle: 'The Lego Batman Movie',
    originalLanguage: 'en',
    year: 2017,
    releaseDate: '2017-02-08',
    runtimeMinutes: 104,
    genres: ['animation', 'comedy', 'family'],
    directors: ['Chris McKay'],
    cast: [
      { name: 'Will Arnett', character: 'Batman' },
      { name: 'Michael Cera', character: 'Robin' },
      { name: 'Rosario Dawson', character: 'Barbara Gordon' },
    ],
    titles: { fr: 'Lego Batman, le film', de: 'The Lego Batman Movie' },
    synopses: {
      ...none,
      en: 'A brick-built Batman learns that he can’t save Gotham on his own.',
      fr: 'Un Batman en briques découvre qu’il ne peut pas sauver Gotham tout seul.',
      de: 'Ein Batman aus Bausteinen lernt, dass er Gotham nicht allein retten kann.',
    },
  }),
  film({
    tmdbId: 364,
    title: 'Batman Returns',
    originalTitle: 'Batman Returns',
    originalLanguage: 'en',
    year: 1992,
    releaseDate: '1992-06-19',
    runtimeMinutes: 126,
    genres: ['action', 'fantasy'],
    directors: ['Tim Burton'],
    cast: [
      { name: 'Michael Keaton', character: 'Bruce Wayne' },
      { name: 'Danny DeVito', character: 'Penguin' },
      { name: 'Michelle Pfeiffer', character: 'Catwoman' },
    ],
    titles: { fr: 'Batman : Le Défi' },
    synopses: {
      ...none,
      en: 'Batman takes on the Penguin and Catwoman during a cold Gotham Christmas.',
      fr: 'Batman affronte le Pingouin et Catwoman pendant un Noël glacial à Gotham.',
    },
  }),
  film({
    tmdbId: 329865,
    title: 'Arrival',
    originalTitle: 'Arrival',
    originalLanguage: 'en',
    year: 2016,
    releaseDate: '2016-11-10',
    runtimeMinutes: 116,
    genres: ['drama', 'sci-fi'],
    directors: ['Denis Villeneuve'],
    cast: [
      { name: 'Amy Adams', character: 'Louise Banks' },
      { name: 'Jeremy Renner', character: 'Ian Donnelly' },
      { name: 'Forest Whitaker', character: 'Colonel Weber' },
    ],
    titles: { fr: 'Premier Contact', de: 'Arrival' },
    synopses: {
      ...none,
      en: 'A linguist is asked to talk with the visitors of twelve spacecraft that landed around the world.',
      fr: 'Une linguiste doit communiquer avec les occupants de douze vaisseaux posés sur la Terre.',
      de: 'Eine Linguistin soll mit den Besuchern von zwölf gelandeten Raumschiffen sprechen.',
    },
  }),
  film({
    tmdbId: 438631,
    title: 'Dune',
    originalTitle: 'Dune',
    originalLanguage: 'en',
    year: 2021,
    releaseDate: '2021-09-15',
    runtimeMinutes: 155,
    genres: ['sci-fi', 'adventure'],
    directors: ['Denis Villeneuve'],
    cast: [
      { name: 'Timothée Chalamet', character: 'Paul Atreides' },
      { name: 'Rebecca Ferguson', character: 'Jessica' },
      { name: 'Oscar Isaac', character: 'Leto Atreides' },
    ],
    titles: { fr: 'Dune', de: 'Dune', ar: 'كثيب' },
    synopses: {
      en: 'Paul Atreides travels to the desert planet Arrakis, the most dangerous place in the universe.',
      fr: 'Paul Atreides part pour Arrakis, la planète désertique la plus dangereuse de l’univers.',
      de: 'Paul Atreides reist auf den Wüstenplaneten Arrakis, den gefährlichsten Ort des Universums.',
      ar: 'يسافر بول أتريدس إلى كوكب أراكيس الصحراوي، أخطر مكان في الكون.',
    },
  }),
];
