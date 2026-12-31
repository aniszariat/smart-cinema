import {
  ageRatingSchema,
  importTmdbFilm,
  type AdminFilm,
  type AgeRating,
  type TmdbResult,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { Alert } from '../../../components/Alert';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { buttonClass } from '../../../components/buttonClass';
import { cx } from '../../../components/cx';
import { SelectField, TextField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { ApiError, apiRequest } from '../../../lib/api';
import { formatList } from '../../../lib/format';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { Poster } from '../../browse/Poster';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { AdminNotice } from '../shell/AdminNotice';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { missingLanguages } from './languages';
import { refreshFilms, tmdbEnabledQuery, tmdbSearchQuery } from './queries';
import { TranslationChips } from './TranslationChips';

/** AD-04: search The Movie Database and import a film. Only offered when a TMDB key is set. */
export function TmdbImportPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const enabled = useQuery(tmdbEnabledQuery(lang));
  const breadcrumb = [{ label: t('nav.films'), to: path('films') }, { label: t('tmdb.title') }];
  if (enabled.data === false) {
    return (
      <AdminNotice
        icon="film"
        title={t('tmdb.off')}
        action={
          <Link to={path('films')} className={buttonClass({ variant: 'secondary' })}>
            {t('film.toFilms')}
          </Link>
        }
      >
        {t('tmdb.offBody')}
      </AdminNotice>
    );
  }
  return (
    <AdminPage title={t('tmdb.title')} lead={t('tmdb.lead')} breadcrumb={breadcrumb}>
      {enabled.data ? <TmdbSearch /> : <Loaded query={enabled}>{() => null}</Loaded>}
      <p className="text-caption text-muted">{t('tmdb.attribution')}</p>
    </AdminPage>
  );
}

function TmdbSearch() {
  const { t } = useAdminT();
  const lang = useLocale();
  const [params, setParams] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const [typed, setTyped] = useState(q);
  const [error, setError] = useState(false);
  const [picked, setPicked] = useState<number>();
  const search = useQuery(tmdbSearchQuery(lang, q));

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = typed.trim();
    setError(value === '');
    if (value === '') {
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    setPicked(undefined);
    setParams({ q: value });
  };

  const results = search.data?.results ?? [];
  const selected = results.find((r) => r.tmdbId === picked) ?? results[0];
  return (
    <>
      <form role="search" noValidate onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <TextField
          type="search"
          name="q"
          label={t('tmdb.query')}
          start={<Icon name="search" />}
          value={typed}
          error={error ? t('tmdb.queryRequired') : undefined}
          onChange={(event) => {
            setTyped(event.currentTarget.value);
            if (error) setError(false);
          }}
          className="w-full max-w-xl flex-1 basis-80"
        />
        <Button type="submit" className={cx(error && 'mb-7')}>
          {t('tmdb.search')}
        </Button>
      </form>

      {q === '' ? (
        <p className="text-muted">{t('tmdb.start')}</p>
      ) : (
        <Loaded
          query={search}
          isEmpty={(data) => data.results.length === 0}
          empty={t('tmdb.noResults', { q })}
        >
          {() => (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <section aria-label={t('tmdb.resultsLabel')} className="grid gap-2">
                <p className="text-small text-muted" role="status">
                  {t('tmdb.results', { count: results.length, q })}
                </p>
                {results.map((result) => (
                  <ResultButton
                    key={result.tmdbId}
                    result={result}
                    pressed={result === selected}
                    onPick={() => {
                      setPicked(result.tmdbId);
                    }}
                  />
                ))}
              </section>
              {selected && <ResultDetails key={selected.tmdbId} result={selected} />}
            </div>
          )}
        </Loaded>
      )}
    </>
  );
}

function ResultButton({
  result,
  pressed,
  onPick,
}: {
  result: TmdbResult;
  pressed: boolean;
  onPick: () => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onPick}
      className={cx(
        'flex cursor-pointer items-center gap-3.5 rounded-card border px-3 py-2.5 text-start transition-colors',
        pressed
          ? 'border-brand bg-surface ring-1 ring-brand'
          : 'border-border bg-surface hover:bg-hover',
      )}
    >
      <span className="w-10 shrink-0">
        <Poster film={{ title: '', posterUrl: result.posterUrl }} />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-semibold">{result.title}</span>
        <span className="text-small text-muted">
          {[result.year, formatList(result.directors, lang)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {result.filmId && <Badge>{t('tmdb.inCatalogue')}</Badge>}
    </button>
  );
}

/** What TMDB has on the film, then the import: an age rating is the one thing to add. */
function ResultDetails({ result }: { result: TmdbResult }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const [imported, setImported] = useState<AdminFilm>();
  const facts = [
    result.year,
    result.runtimeMinutes && t('unit.minutes', { count: result.runtimeMinutes }),
    formatList(
      result.genres.map((g) => g.name),
      lang,
    ),
  ].filter(Boolean);
  return (
    <section
      aria-label={t('tmdb.detailsLabel')}
      className="grid gap-4 rounded-card border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap gap-5">
        <span className="w-30 shrink-0">
          <Poster film={result} />
        </span>
        <div className="grid min-w-50 flex-1 content-start gap-1.5">
          <h2 className="font-heading text-h3 font-medium">{result.title}</h2>
          <p className="text-small text-muted">{facts.join(' · ')}</p>
          <p className="mt-1.5 text-small">{result.synopsis}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-small">
        {result.directors.length > 0 && (
          <>
            <dt className="text-muted">
              {t('tmdb.directors', { count: result.directors.length })}
            </dt>
            <dd>{formatList(result.directors, lang)}</dd>
          </>
        )}
        {result.cast.length > 0 && (
          <>
            <dt className="text-muted">{t('tmdb.cast')}</dt>
            <dd>{formatList(result.cast, lang)}</dd>
          </>
        )}
        <dt className="text-muted">{t('tmdb.texts')}</dt>
        <dd>
          <TranslationChips done={result.texts} />
        </dd>
      </dl>

      {imported ? (
        <Alert
          tone="success"
          role="status"
          action={
            <Link
              to={path(`films/${imported.id}`)}
              className="font-medium text-link underline-offset-4 hover:underline"
            >
              {t('tmdb.edit')}
            </Link>
          }
        >
          {t('tmdb.imported', {
            title: result.title,
            next: Object.values(result.texts).every(Boolean)
              ? t('tmdb.checkIt')
              : t('tmdb.addTexts', { languages: missingLanguages(result.texts, lang) }),
          })}
        </Alert>
      ) : result.filmId ? (
        <Alert
          action={
            <Link
              to={path(`films/${result.filmId}`)}
              className="font-medium text-link underline-offset-4 hover:underline"
            >
              {t('tmdb.open')}
            </Link>
          }
        >
          {t('tmdb.exists')}
        </Alert>
      ) : (
        <ImportForm result={result} onImported={setImported} />
      )}
    </section>
  );
}

function ImportForm({
  result,
  onImported,
}: {
  result: TmdbResult;
  onImported: (film: AdminFilm) => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const alert = useFormAlert();
  const [age, setAge] = useState<AgeRating | ''>('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      noValidate
      className="grid gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!age) {
          setMissing(true);
          event.currentTarget.querySelector('select')?.focus();
          return;
        }
        alert.clear();
        setBusy(true);
        apiRequest(importTmdbFilm, {
          body: { tmdbId: result.tmdbId, ageRating: age },
          language: lang,
        })
          .then(
            async (film) => {
              onImported(film);
              await refreshFilms(queryClient);
            },
            async (error: unknown) => {
              // Someone imported it meanwhile: the refreshed result says so, with its link.
              if (error instanceof ApiError && error.code === 'FILM_EXISTS') {
                await refreshFilms(queryClient);
                return;
              }
              alert.show(t(failure(error, {}), { ns: 'translation' }));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      <div className="flex flex-wrap items-start gap-3">
        <SelectField
          label={t('tmdb.age')}
          value={age}
          hint={missing ? undefined : t('tmdb.ageHint')}
          error={missing ? t('tmdb.ageHint') : undefined}
          onChange={(event) => {
            const value = ageRatingSchema.safeParse(event.currentTarget.value);
            setAge(value.success ? value.data : '');
            if (value.success) setMissing(false);
          }}
          className="min-w-50 flex-1"
        >
          <option value="">{t('film.field.ageChoose')}</option>
          {ageRatingSchema.options.map((rating) => (
            <option key={rating} value={rating}>
              {rating === 'all' ? t('age.all', { ns: 'translation' }) : `${rating}+`}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="primary" loading={busy} className="mt-7">
          {t('tmdb.importFilm')}
        </Button>
      </div>
    </form>
  );
}
