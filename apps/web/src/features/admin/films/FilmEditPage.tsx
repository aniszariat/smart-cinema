import {
  ageRatingSchema,
  createFilm,
  creditRoleSchema,
  isLocale,
  isRtl,
  LOCALES,
  SYNOPSIS_MAX_LENGTH,
  tunisToday,
  updateFilm,
  type AdminFilm,
  type CreditRole,
  type Locale,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Tabs as RadixTabs } from 'radix-ui';
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router';

import { languageName, useLocale } from '../../../app/language';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { buttonClass } from '../../../components/buttonClass';
import { cx } from '../../../components/cx';
import {
  Checkbox,
  FieldError,
  inputClass,
  SelectField,
  TextAreaField,
  TextField,
} from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { IconButton } from '../../../components/IconButton';
import { Tabs, TabsContent, TabsTrigger } from '../../../components/Tabs';
import { useToast } from '../../../components/toastContext';
import { apiRequest } from '../../../lib/api';
import { formatDay } from '../../../lib/format';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { genresQuery } from '../../browse/queries';
import { isNotFound } from '../../browse/notFound';
import { Poster } from '../../browse/Poster';
import { errorText } from '../form';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { AdminNotice } from '../shell/AdminNotice';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';
import {
  creditKey,
  fieldOrder,
  filmDraft,
  filmInput,
  filmProblems,
  isLink,
  MAX_CREDITS,
  MAX_GENRES,
  NAME_MAX,
  textState,
  TITLE_MAX,
  type FilmDraft,
} from './filmForm';
import { languageLabel, ORIGINAL_LANGUAGES } from './languages';
import { adminFilmQuery, refreshFilms } from './queries';

/** AD-04: a catalogue film, opened from the list. */
export function FilmPage() {
  const { filmId = '' } = useParams();
  const { t } = useAdminT();
  const path = useAdminPath();
  const film = useQuery(adminFilmQuery(filmId));
  if (isNotFound(film.error)) {
    return (
      <AdminNotice
        icon="film"
        title={t('film.notFound')}
        action={
          <Link to={path('films')} className={buttonClass({ variant: 'secondary' })}>
            {t('film.toFilms')}
          </Link>
        }
      >
        {t('film.notFoundBody')}
      </AdminNotice>
    );
  }
  if (!film.data) {
    return (
      <AdminPage
        title={t('film.editTitle')}
        breadcrumb={[{ label: t('nav.films'), to: path('films') }]}
      >
        <Loaded query={film}>{() => null}</Loaded>
      </AdminPage>
    );
  }
  return <FilmEditor key={film.data.id} film={film.data} />;
}

/** AD-04: a film added by hand. */
export function NewFilmPage() {
  return <FilmEditor />;
}

/** What the panels of the form share. */
interface FormApi {
  draft: FilmDraft;
  /** The input's name, its error (once shown) and the blur that may show it. */
  bind: (name: string) => { name: string; error: string | undefined; onBlur: () => void };
  edit: (name: string, change: (draft: FilmDraft) => FilmDraft) => void;
}

function FilmEditor({ film }: { film?: AdminFilm }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const formId = useId();
  const [draft, setDraft] = useState(() => filmDraft(film));
  // An imported film opens on its first language without text; a new one on English.
  const [tab, setTab] = useState<Locale>(() =>
    film ? (LOCALES.find((l) => textState(film.texts[l]) !== 'done') ?? lang) : 'en',
  );
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const problems = filmProblems(draft);
  // An error shows once the field was left changed, or after a save; it follows the value after.
  const visible = (name: string) => (submitted || shown.has(name) ? problems[name] : undefined);
  const api: FormApi = {
    draft,
    bind: (name) => ({
      name,
      error: errorText(t, visible(name)),
      onBlur: () => {
        if (changed.has(name)) setShown((current) => new Set(current).add(name));
      },
    }),
    edit: (name, change) => {
      setDraft(change);
      if (!changed.has(name)) setChanged((current) => new Set(current).add(name));
    },
  };

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const first = fieldOrder(draft).find((name) => problems[name]);
    if (first !== undefined) {
      const textLang = /^text\.([a-z]{2})\./.exec(first)?.[1];
      flushSync(() => {
        setSubmitted(true);
        if (isLocale(textLang)) setTab(textLang);
      });
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    alert.clear();
    setBusy(true);
    const body = filmInput(draft);
    const request = film
      ? apiRequest(updateFilm, { params: { id: film.id }, body, language: lang })
      : apiRequest(createFilm, { body, language: lang });
    request
      .then(
        async (saved) => {
          queryClient.setQueryData(adminFilmQuery(saved.id).queryKey, saved);
          await refreshFilms(queryClient);
          toast(t(film ? 'film.saved' : 'film.added', { title: saved.texts.en.title }), {
            tone: 'success',
          });
          setChanged(new Set());
          setShown(new Set());
          setSubmitted(false);
          if (!film) void navigate(path(`films/${saved.id}`), { replace: true });
        },
        (error: unknown) => {
          alert.show(t(failure(error, {}), { ns: 'translation' }));
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  const name = film ? film.texts[lang].title || film.texts.en.title : t('film.newTitle');
  return (
    <AdminPage
      title={film ? t('film.editTitle') : t('film.newTitle')}
      lead={
        !film
          ? t('film.leadNew')
          : film.source === 'tmdb' && film.importedAt
            ? t('film.leadImported', {
                date: formatDay(tunisToday(new Date(film.importedAt)), lang, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }),
              })
            : t('film.leadManual')
      }
      breadcrumb={[{ label: t('nav.films'), to: path('films') }, { label: name }]}
      actions={
        <>
          <Link to={path('films')} className={buttonClass({ variant: 'ghost' })}>
            {t('form.cancel')}
          </Link>
          <Button type="submit" form={formId} variant="primary" loading={busy}>
            {t('film.save')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={save}
        className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]"
      >
        <div className="grid min-w-0 gap-6">
          {alert.node}
          <TextsPanel api={api} tab={tab} onTab={setTab} />
          <DetailsPanel api={api} />
          <PeoplePanel api={api} />
        </div>
        <aside className="grid items-start gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <Panel title={t('film.visibility')} note={t('film.publishedNote')}>
            <Checkbox
              name="isPublished"
              label={t('film.published')}
              checked={draft.isPublished}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                api.edit('isPublished', (d) => ({ ...d, isPublished: checked }));
              }}
            />
          </Panel>
          <PosterPanel api={api} />
          <BackdropPanel api={api} />
          {film && <ProgrammePanel film={film} />}
        </aside>
      </form>
    </AdminPage>
  );
}

/** The title and synopsis of each language, one tab each, named in its own language. */
function TextsPanel({
  api,
  tab,
  onTab,
}: {
  api: FormApi;
  tab: Locale;
  onTab: (lang: Locale) => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const setText = (l: Locale, part: 'title' | 'synopsis', value: string) => {
    api.edit(`text.${l}.${part}`, (d) => ({
      ...d,
      texts: { ...d.texts, [l]: { ...d.texts[l], [part]: value } },
    }));
  };
  return (
    <Panel title={t('film.texts')} note={t('film.textsNote')}>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (isLocale(value)) onTab(value);
        }}
      >
        <RadixTabs.List
          aria-label={t('film.language')}
          className="mb-5 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
        >
          {LOCALES.map((l) => {
            const state = textState(api.draft.texts[l]);
            const wrong =
              api.bind(`text.${l}.title`).error !== undefined ||
              api.bind(`text.${l}.synopsis`).error !== undefined;
            return (
              <TabsTrigger key={l} value={l} className="inline-flex items-center gap-2">
                <span lang={l}>{languageName(l)}</span>
                {wrong ? (
                  <>
                    <Icon name="alert" size={16} className="text-danger" />
                    <span className="sr-only">{t('film.textError')}</span>
                  </>
                ) : (
                  state !== 'done' && (
                    <span className="rounded-full border border-dashed border-warning px-1.5 text-caption text-warning">
                      {t(state === 'empty' ? 'film.textEmpty' : 'film.textPartial')}
                    </span>
                  )
                )}
              </TabsTrigger>
            );
          })}
        </RadixTabs.List>
        {LOCALES.map((l) => {
          const text = api.draft.texts[l];
          const dir = isRtl(l) ? 'rtl' : 'ltr';
          return (
            <TabsContent key={l} value={l} className="grid gap-4">
              {l !== 'en' && textState(text) === 'empty' && (
                <Alert tone="warning">
                  {t('film.emptyNote', { language: languageLabel(l, lang) })}
                </Alert>
              )}
              <TextField
                label={t('film.field.title')}
                {...api.bind(`text.${l}.title`)}
                value={text.title}
                maxLength={TITLE_MAX + 50}
                onChange={(event) => {
                  setText(l, 'title', event.currentTarget.value);
                }}
                dir={dir}
                lang={l}
              />
              <TextAreaField
                label={t('film.field.synopsis')}
                {...api.bind(`text.${l}.synopsis`)}
                value={text.synopsis}
                maxLength={SYNOPSIS_MAX_LENGTH}
                rows={6}
                onChange={(event) => {
                  setText(l, 'synopsis', event.currentTarget.value);
                }}
                dir={dir}
                lang={l}
              />
            </TabsContent>
          );
        })}
      </Tabs>
    </Panel>
  );
}

function DetailsPanel({ api }: { api: FormApi }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const genres = useQuery(genresQuery(lang)).data ?? [];
  const { draft } = api;
  const set = (name: 'originalTitle' | 'year' | 'runtimeMinutes' | 'releaseDate' | 'trailerUrl') =>
    ({
      ...api.bind(name),
      value: draft[name],
      onChange: (event: { currentTarget: { value: string } }) => {
        const value = event.currentTarget.value;
        api.edit(name, (d) => ({ ...d, [name]: value }));
      },
    }) as const;
  const languages = [
    ...new Set<string>([...ORIGINAL_LANGUAGES, draft.originalLanguage].filter(Boolean)),
  ]
    .map((code) => ({ code, label: languageLabel(code, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const full = draft.genres.length >= MAX_GENRES;
  const genresError = api.bind('genres').error;
  return (
    <Panel title={t('film.details')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          label={t('film.field.originalTitle')}
          {...set('originalTitle')}
          className="sm:col-span-2"
        />
        <SelectField
          label={t('film.field.originalLanguage')}
          name="originalLanguage"
          value={draft.originalLanguage}
          error={api.bind('originalLanguage').error}
          onChange={(event) => {
            const value = event.currentTarget.value;
            api.edit('originalLanguage', (d) => ({ ...d, originalLanguage: value }));
          }}
        >
          {languages.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('film.field.year')}
          hint={t('film.field.yearHint')}
          inputMode="numeric"
          dir="ltr"
          {...set('year')}
        />
        <TextField
          label={t('film.field.runtime')}
          inputMode="numeric"
          dir="ltr"
          {...set('runtimeMinutes')}
        />
        <SelectField
          label={t('film.field.age')}
          name="ageRating"
          value={draft.ageRating}
          error={api.bind('ageRating').error}
          onChange={(event) => {
            const value = ageRatingSchema.safeParse(event.currentTarget.value);
            api.edit('ageRating', (d) => ({ ...d, ageRating: value.success ? value.data : '' }));
          }}
        >
          {draft.ageRating === '' && <option value="">{t('film.field.ageChoose')}</option>}
          {ageRatingSchema.options.map((age) => (
            <option key={age} value={age}>
              {age === 'all' ? t('age.all', { ns: 'translation' }) : `${age}+`}
            </option>
          ))}
        </SelectField>
        <TextField
          type="date"
          label={t('film.field.releaseDate')}
          {...set('releaseDate')}
          className="sm:col-span-2"
        />
        <TextField
          type="url"
          inputMode="url"
          dir="ltr"
          label={t('film.field.trailer')}
          placeholder="https://www.youtube.com/watch?v=…"
          {...set('trailerUrl')}
          className="sm:col-span-2 lg:col-span-4"
        />
      </div>
      <fieldset className="mt-5 grid gap-2">
        <legend className="mb-2 text-small font-medium">
          {t('film.field.genres')}{' '}
          <span className="font-normal text-muted">{t('film.field.genresHint')}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {genres.map((genre) => {
            const checked = draft.genres.includes(genre.slug);
            return (
              <label
                key={genre.slug}
                className={cx(
                  'inline-flex min-h-10 items-center gap-2 rounded-full border border-border-strong px-3 text-small',
                  !checked && full ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                  checked && 'bg-surface-raised',
                )}
              >
                <input
                  type="checkbox"
                  name="genres"
                  value={genre.slug}
                  checked={checked}
                  disabled={!checked && full}
                  aria-invalid={genresError ? true : undefined}
                  onChange={(event) => {
                    const on = event.currentTarget.checked;
                    api.edit('genres', (d) => ({
                      ...d,
                      genres: on
                        ? [...d.genres, genre.slug]
                        : d.genres.filter((slug) => slug !== genre.slug),
                    }));
                  }}
                  className="size-4 accent-primary"
                />
                {genre.name}
              </label>
            );
          })}
        </div>
        {genresError && <FieldError>{genresError}</FieldError>}
      </fieldset>
    </Panel>
  );
}

/** Directors, producers, writers, composers and the cast, each on a line. */
function PeoplePanel({ api }: { api: FormApi }) {
  const { t } = useAdminT();
  const addButton = useRef<HTMLButtonElement>(null);
  const { credits } = api.draft;
  const focusName = (key: string | undefined) => {
    const input = key ? document.querySelector<HTMLElement>(`[name="credit.${key}.name"]`) : null;
    (input ?? addButton.current)?.focus();
  };
  const setCredit = (
    key: string,
    change: Partial<{ role: CreditRole; name: string; character: string }>,
    field: string,
  ) => {
    api.edit(`credit.${key}.${field}`, (d) => ({
      ...d,
      credits: d.credits.map((c) => (c.key === key ? { ...c, ...change } : c)),
    }));
  };
  return (
    <Panel
      title={t('film.people.title')}
      note={t('film.people.note')}
      flush
      action={
        <Button
          ref={addButton}
          size="sm"
          disabled={credits.length >= MAX_CREDITS}
          onClick={() => {
            const key = creditKey();
            flushSync(() => {
              api.edit('credits', (d) => ({
                ...d,
                credits: [...d.credits, { key, role: 'cast', name: '', character: '' }],
              }));
            });
            focusName(key);
          }}
        >
          <Icon name="plus" />
          {t('film.people.add')}
        </Button>
      }
    >
      <div className={tableScrollClass}>
        <table className={cx(tableClass, 'min-w-140')}>
          <thead>
            <tr>
              <th scope="col" className={cx(headCellClass, 'w-[22%]')}>
                {t('film.people.role')}
              </th>
              <th scope="col" className={cx(headCellClass, 'w-[38%]')}>
                {t('film.people.name')}
              </th>
              <th scope="col" className={headCellClass}>
                {t('film.people.character')}
              </th>
              <th scope="col" className={cx(headCellClass, 'w-14')}>
                <span className="sr-only">{t('film.people.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {credits.length === 0 && (
              <tr>
                <td colSpan={4} className={cx(cellClass, 'py-6 text-center text-muted')}>
                  {t('film.people.none')}
                </td>
              </tr>
            )}
            {credits.map((credit, index) => {
              const n = index + 1;
              const nameField = api.bind(`credit.${credit.key}.name`);
              const characterField = api.bind(`credit.${credit.key}.character`);
              return (
                <tr key={credit.key}>
                  <td className={cellClass}>
                    <select
                      aria-label={t('film.people.roleOf', { n })}
                      value={credit.role}
                      onChange={(event) => {
                        const role = creditRoleSchema.parse(event.currentTarget.value);
                        setCredit(credit.key, { role }, 'role');
                      }}
                      className={cx(inputClass, 'h-10 cursor-pointer')}
                    >
                      {creditRoleSchema.options.map((role) => (
                        <option key={role} value={role}>
                          {t(`film.role.${role}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={cx(cellClass, 'align-top')}>
                    <PersonInput
                      field={nameField}
                      label={t('film.people.nameOf', { n })}
                      value={credit.name}
                      onChange={(value) => {
                        setCredit(credit.key, { name: value }, 'name');
                      }}
                    />
                  </td>
                  <td className={cx(cellClass, 'align-top')}>
                    {credit.role === 'cast' ? (
                      <PersonInput
                        field={characterField}
                        label={t('film.people.characterOf', { n })}
                        value={credit.character}
                        onChange={(value) => {
                          setCredit(credit.key, { character: value }, 'character');
                        }}
                      />
                    ) : (
                      <span className="grid h-10 items-center text-muted">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{t('film.people.noCharacter')}</span>
                      </span>
                    )}
                  </td>
                  <td className={cellClass}>
                    <IconButton
                      icon="trash"
                      label={
                        credit.name.trim()
                          ? t('film.people.remove', { name: credit.name.trim() })
                          : t('film.people.removeEmpty', { n })
                      }
                      onClick={() => {
                        const next = credits[index + 1] ?? credits[index - 1];
                        flushSync(() => {
                          api.edit('credits', (d) => ({
                            ...d,
                            credits: d.credits.filter((c) => c.key !== credit.key),
                          }));
                        });
                        focusName(next?.key);
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function PersonInput({
  field,
  label,
  value,
  onChange,
}: {
  field: ReturnType<FormApi['bind']>;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <input
        name={field.name}
        aria-label={label}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={field.error ? id : undefined}
        value={value}
        maxLength={NAME_MAX + 50}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        onBlur={field.onBlur}
        className={cx(inputClass, 'h-10')}
      />
      {field.error && <FieldError id={id}>{field.error}</FieldError>}
    </div>
  );
}

/** The poster link and what customers will see: the poster, or the title card without one. */
function PosterPanel({ api }: { api: FormApi }) {
  const { t } = useAdminT();
  const { draft } = api;
  const url = draft.posterUrl.trim();
  return (
    <Panel title={t('film.poster')}>
      <div className="grid gap-4">
        <Poster
          film={{
            title: draft.texts.en.title || draft.originalTitle || t('film.newTitle'),
            posterUrl: url && isLink(url) ? url : null,
          }}
          className="mx-auto max-w-48"
        />
        <TextField
          type="url"
          inputMode="url"
          dir="ltr"
          label={t('film.posterLink')}
          hint={t('film.posterHint')}
          {...api.bind('posterUrl')}
          value={draft.posterUrl}
          onChange={(event) => {
            const value = event.currentTarget.value;
            api.edit('posterUrl', (d) => ({ ...d, posterUrl: value }));
          }}
        />
      </div>
    </Panel>
  );
}

function BackdropPanel({ api }: { api: FormApi }) {
  const { t } = useAdminT();
  const { draft } = api;
  const url = draft.backdropUrl.trim();
  return (
    <Panel title={t('film.backdrop')}>
      <div className="grid gap-4">
        {url && isLink(url) ? (
          <img
            src={url}
            alt=""
            className="aspect-video w-full rounded-control bg-surface-raised object-cover"
          />
        ) : (
          <div className="grid aspect-video place-items-center rounded-control border border-dashed border-border-strong text-small text-muted">
            {t('film.noBackdrop')}
          </div>
        )}
        <TextField
          type="url"
          inputMode="url"
          dir="ltr"
          label={t('film.backdropLink')}
          hint={t('film.backdropHint')}
          {...api.bind('backdropUrl')}
          value={draft.backdropUrl}
          onChange={(event) => {
            const value = event.currentTarget.value;
            api.edit('backdropUrl', (d) => ({ ...d, backdropUrl: value }));
          }}
        />
      </div>
    </Panel>
  );
}

/** How much of the programme the film fills, with the way to the planner. */
function ProgrammePanel({ film }: { film: AdminFilm }) {
  const { t } = useAdminT();
  const path = useAdminPath();
  const some = film.upcomingShowtimes > 0;
  return (
    <Panel title={t('film.programme')}>
      <div className="grid justify-items-start gap-2">
        <p>
          {some
            ? t('film.programmeLine', {
                showtimes: t('film.showtimes', { count: film.upcomingShowtimes }),
                cinemas: t('film.cinemas', { count: film.showingCinemas }),
              })
            : t('film.noProgramme')}
        </p>
        <Link
          to={path('showtimes')}
          className="font-medium text-link underline-offset-4 hover:underline"
        >
          {some ? t('film.toPlanner') : t('dashboard.openPlanner')}
        </Link>
      </div>
    </Panel>
  );
}
