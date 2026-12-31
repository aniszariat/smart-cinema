import { filmInputSchema } from '@smart-cinema/shared';
import { describe, expect, it } from 'vitest';

import {
  creditKey,
  fieldOrder,
  filmDraft,
  filmInput,
  filmProblems,
  textState,
  type FilmDraft,
} from './filmForm';

function filled(): FilmDraft {
  const draft = filmDraft();
  return {
    ...draft,
    texts: { ...draft.texts, en: { title: 'Dune', synopsis: 'A desert planet.' } },
    originalTitle: 'Dune',
    year: '2021',
    runtimeMinutes: '155',
    ageRating: '12',
    releaseDate: '2027-01-08',
  };
}

describe('film form', () => {
  it('starts a new film hidden from customers, with English to fill in', () => {
    const draft = filmDraft();
    expect(draft.isPublished).toBe(false);
    expect(draft.originalLanguage).toBe('en');
    const problems = filmProblems(draft);
    expect(problems['text.en.title']).toBe('form.required');
    expect(problems['text.fr.title']).toBeUndefined();
    expect(fieldOrder(draft).find((name) => problems[name])).toBe('text.en.title');
  });

  it('checks numbers, dates, links, lengths and people', () => {
    const key = creditKey();
    const problems = filmProblems({
      ...filled(),
      year: '1700',
      runtimeMinutes: '90.5',
      releaseDate: '2027-02-30',
      trailerUrl: 'youtube.com/watch',
      posterUrl: '/media/posters/dune.jpg',
      texts: { ...filled().texts, ar: { title: 'د'.repeat(201), synopsis: '' } },
      credits: [{ key, role: 'director', name: ' ', character: 'ignored' }],
    });
    expect(problems).toEqual({
      year: 'film.error.year',
      runtimeMinutes: 'film.error.runtime',
      releaseDate: 'film.error.releaseDate',
      trailerUrl: 'film.error.link',
      'text.ar.title': 'form.tooLong|200',
      [`credit.${key}.name`]: 'form.required',
    });
  });

  it('sends the crew before the cast, trimmed, and empty links as none', () => {
    const draft: FilmDraft = {
      ...filled(),
      texts: { ...filled().texts, fr: { title: ' Dune ', synopsis: '' } },
      credits: [
        { key: creditKey(), role: 'cast', name: ' Zendaya ', character: ' Chani ' },
        { key: creditKey(), role: 'composer', name: 'Hans Zimmer', character: 'not kept' },
        { key: creditKey(), role: 'cast', name: 'Josh Brolin', character: '' },
      ],
    };
    expect(filmProblems(draft)).toEqual({});
    const input = filmInput(draft);
    expect(filmInputSchema.parse(input)).toEqual(input);
    expect(input.credits).toEqual([
      { role: 'composer', name: 'Hans Zimmer', character: null },
      { role: 'cast', name: 'Zendaya', character: 'Chani' },
      { role: 'cast', name: 'Josh Brolin', character: null },
    ]);
    expect(input.texts.fr).toEqual({ title: 'Dune', synopsis: '' });
    expect(input).toMatchObject({ year: 2021, runtimeMinutes: 155, trailerUrl: null });
    expect(textState(draft.texts.fr)).toBe('partial');
    expect(textState(draft.texts.de)).toBe('empty');
  });
});
