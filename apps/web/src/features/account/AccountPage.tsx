import {
  changePassword,
  type CodeChannel,
  deleteMe,
  formatPhone,
  setFavouriteGenres,
  updateMe,
  type Me,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { languageName, LANGUAGES, useLocale, useSwitchLanguage } from '../../app/language';
import { useTheme } from '../../app/preferences';
import { Alert } from '../../components/Alert';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { Chip } from '../../components/Chip';
import { cx } from '../../components/cx';
import { ConfirmFormDialog } from '../../components/Dialog';
import { Field, inputClass, PasswordField, SelectField, TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { useToast } from '../../components/toastContext';
import { apiRequest } from '../../lib/api';
import { endSession } from '../../lib/session';
import { useAuth } from '../auth/authContext';
import { RequireAuth } from '../auth/AuthPages';
import { currentPassword, newPassword, personName } from '../auth/formRules';
import { useForm } from '../auth/useForm';
import { failure, useFormAlert } from '../auth/useFormAlert';
import { VerifyBanner } from '../auth/VerifyBanner';
import { genresQuery } from '../browse/queries';
import { ltr } from '../checkout/card';
import { bookingsQuery } from '../tickets/queries';
import { phoneDigits, phoneRule, phoneValue } from './phone';

/**
 * Account (docs/01 A-06, A-07): profile, language, theme and payment codes, favourite genres,
 * password, sign out and deleting the account.
 */
export function AccountPage() {
  const { t } = useTranslation();
  return (
    <RequireAuth gate={t('auth.gate.account')}>
      <Account />
    </RequireAuth>
  );
}

function Account() {
  const { t } = useTranslation();
  const { user } = useAuth();
  useDocumentTitle(t('nav.account'));
  if (!user) return null;
  return (
    <div className={cx(containerClass, 'grid max-w-3xl gap-4 pt-6 pb-12')}>
      <h1 className="text-h1">{t('nav.account')}</h1>
      <VerifyBanner />
      <Profile user={user} />
      <Preferences user={user} />
      <FavouriteGenres user={user} />
      <Password user={user} />
      <SignOut />
      <DeleteAccount />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <Card asChild className="grid gap-4 p-5 sm:p-6">
      <section aria-labelledby={id}>
        <h2 id={id} className="font-body text-h3">
          {title}
        </h2>
        {children}
      </section>
    </Card>
  );
}

type T = (key: string) => string;
const errorText = (t: T, key: string | undefined) => (key === undefined ? undefined : t(key));

function Profile({ user }: { user: Me }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const toast = useToast();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm(
    { firstName: personName, lastName: personName },
    { firstName: user.firstName, lastName: user.lastName },
  );
  const text = (key: 'firstName' | 'lastName') => ({
    ...form.field(key),
    error: errorText(t, form.field(key).error),
    value: String(form.values[key]),
    onChange: (event: { target: { value: string } }) => {
      form.set(key, event.target.value);
    },
  });
  return (
    <Section title={t('account.profile')}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          const values = form.submit(event);
          if (!values) return;
          alert.clear();
          setBusy(true);
          apiRequest(updateMe, {
            body: {
              firstName: String(values.firstName).trim(),
              lastName: String(values.lastName).trim(),
            },
          })
            .then(
              (me) => {
                setUser(me);
                toast(t('account.saved'), { tone: 'success' });
              },
              (error: unknown) => {
                alert.show(t(failure(error, {})));
              },
            )
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        {alert.node}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField {...text('firstName')} label={t('auth.firstName')} autoComplete="given-name" />
          <TextField {...text('lastName')} label={t('auth.lastName')} autoComplete="family-name" />
        </div>
        <div className="grid gap-1.5">
          <span className="text-small font-medium">{t('auth.email')}</span>
          <p className="flex flex-wrap items-center gap-2">
            <span className="break-all">{user.email}</span>
            {user.emailVerified ? (
              <Badge className="border-success text-success">{t('account.verified')}</Badge>
            ) : (
              <Badge className="border-warning text-warning">{t('account.unverified')}</Badge>
            )}
          </p>
        </div>
        <Button type="submit" variant="primary" className="justify-self-start" loading={busy}>
          {t('account.save')}
        </Button>
      </form>
    </Section>
  );
}

/**
 * Language and theme, which follow the customer to other devices (docs/01 A-06), and where payment
 * codes go (A-07).
 */
function Preferences({ user }: { user: Me }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const switchLanguage = useSwitchLanguage();
  const [theme, setTheme] = useTheme();
  const themeLabel = useId();
  return (
    <Section title={t('account.preferences')}>
      <SelectField
        label={t('account.language')}
        hint={t('account.languageHint')}
        value={lang}
        className="sm:max-w-xs"
        onChange={(event) => {
          const next = LANGUAGES.find((l) => l === event.target.value);
          if (next) switchLanguage(next);
        }}
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>
            {languageName(l)}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-1.5">
        <span id={themeLabel} className="text-small font-medium">
          {t('account.theme')}
        </span>
        <div
          role="group"
          aria-labelledby={themeLabel}
          className="inline-flex justify-self-start rounded-control border border-border-strong p-1"
        >
          {(['dark', 'light'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={theme === option}
              onClick={() => {
                setTheme(option);
              }}
              className={cx(
                'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[calc(var(--radius-control)-4px)] px-4 font-medium',
                theme === option ? 'bg-text text-bg' : 'text-muted hover:text-text',
              )}
            >
              <Icon name={option === 'dark' ? 'moon' : 'sun'} size={16} />
              {t(`theme.${option}`)}
            </button>
          ))}
        </div>
      </div>
      <PaymentCodes user={user} />
    </Section>
  );
}

/** Email or SMS for payment codes, and the mobile number SMS needs (docs/01 A-07). */
function PaymentCodes({ user }: { user: Me }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const toast = useToast();
  const alert = useFormAlert();
  const legendId = useId();
  const hintId = useId();
  const phoneRef = useRef<HTMLInputElement>(null);
  const [channel, setChannel] = useState<CodeChannel>(user.paymentCodeChannel);
  const [phone, setPhone] = useState(phoneDigits(user.phone));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recheck = (digits: string, next: CodeChannel) => {
    if (error !== null) setError(phoneRule(digits, next));
  };
  return (
    <form
      noValidate
      className="grid gap-4 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const found = phoneRule(phone, channel);
        setError(found);
        if (found) {
          phoneRef.current?.focus();
          return;
        }
        alert.clear();
        setBusy(true);
        apiRequest(updateMe, {
          body: { phone: phoneValue(phone), paymentCodeChannel: channel },
        })
          .then(
            (me) => {
              setUser(me);
              toast(
                me.paymentCodeChannel === 'sms' && me.phone
                  ? t('account.codesSms', { phone: ltr(formatPhone(me.phone)) })
                  : t('account.codesEmail', { email: me.email }),
                { tone: 'success' },
              );
            },
            (failed: unknown) => {
              alert.show(t(failure(failed, {})));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      <fieldset className="grid gap-2" aria-describedby={hintId}>
        <legend id={legendId} className="text-small font-medium">
          {t('account.codesBy')}
        </legend>
        <p id={hintId} className="text-small text-muted">
          {t('account.codesLead')}
        </p>
        {(['email', 'sms'] as const).map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem]"
          >
            <input
              type="radio"
              name="paymentCodeChannel"
              value={option}
              checked={channel === option}
              onChange={() => {
                setChannel(option);
                recheck(phone, option);
              }}
              className="size-5 shrink-0 cursor-pointer accent-primary"
            />
            <span>
              {t(option === 'email' ? 'account.byEmail' : 'account.bySms')}
              {option === 'email' && (
                <span className="text-muted">
                  {' · '}
                  <bdi>{user.email}</bdi>
                </span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <Field
        label={t('account.phone')}
        hint={t('account.phoneHint')}
        error={error === null ? undefined : t(error)}
        className="sm:max-w-xs"
      >
        {(ids) => (
          <div dir="ltr" className="flex">
            <span
              aria-hidden="true"
              className="num inline-flex items-center rounded-s-control border border-e-0 border-border-strong bg-surface-raised px-3 text-muted"
            >
              +216
            </span>
            <input
              {...ids}
              ref={phoneRef}
              type="tel"
              name="phone"
              dir="ltr"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={8}
              className={cx(inputClass, 'num rounded-s-none')}
              value={phone}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, '').slice(0, 8);
                setPhone(digits);
                recheck(digits, channel);
              }}
              onBlur={(event) => {
                if (event.currentTarget.value) setError(phoneRule(phone, channel));
              }}
            />
          </div>
        )}
      </Field>
      <Button type="submit" className="justify-self-start" loading={busy}>
        {t('account.codesSave')}
      </Button>
    </form>
  );
}

function FavouriteGenres({ user }: { user: Me }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { setUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const genres = useQuery(genresQuery(lang));
  const groupLabel = useId();
  const [picked, setPicked] = useState<string[]>(user.favouriteGenres);
  const [busy, setBusy] = useState(false);
  return (
    <Section title={t('account.genres')}>
      <p id={groupLabel} className="-mt-2 text-muted">
        {t('account.genresLead')}
      </p>
      <div role="group" aria-labelledby={groupLabel} className="flex flex-wrap gap-2">
        {genres.data?.map((genre) => {
          const on = picked.includes(genre.slug);
          return (
            <Chip
              key={genre.slug}
              pressed={on}
              onClick={() => {
                setPicked(on ? picked.filter((g) => g !== genre.slug) : [...picked, genre.slug]);
              }}
            >
              {genre.name}
            </Chip>
          );
        })}
      </div>
      <Button
        variant="secondary"
        className="justify-self-start"
        loading={busy}
        onClick={() => {
          setBusy(true);
          apiRequest(setFavouriteGenres, { body: { genres: picked } })
            .then(
              (me) => {
                setUser(me);
                void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
                toast(t('account.genresSaved'), { tone: 'success' });
              },
              () => {
                toast(t('auth.error.generic'), { tone: 'danger' });
              },
            )
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        {t('genres.save')}
      </Button>
    </Section>
  );
}

function Password({ user }: { user: Me }) {
  const { t } = useTranslation();
  // A new form after each change empties the fields.
  const [round, setRound] = useState(0);
  return (
    <Section title={t('account.password')}>
      <PasswordForm
        key={round}
        email={user.email}
        onDone={() => {
          setRound(round + 1);
        }}
      />
    </Section>
  );
}

function PasswordForm({ email, onDone }: { email: string; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm({ current: currentPassword, next: newPassword }, { current: '', next: '' });
  const text = (key: 'current' | 'next') => ({
    ...form.field(key),
    error: errorText(t, form.field(key).error),
    value: String(form.values[key]),
    onChange: (event: { target: { value: string } }) => {
      form.set(key, event.target.value);
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        const values = form.submit(event);
        if (!values) return;
        alert.clear();
        setBusy(true);
        apiRequest(changePassword, {
          body: { currentPassword: String(values.current), newPassword: String(values.next) },
        })
          .then(
            () => {
              toast(t('account.passwordChanged'), { tone: 'success' });
              onDone();
            },
            (error: unknown) => {
              alert.show(t(failure(error, { INVALID_CREDENTIALS: 'account.passwordWrong' })));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      {/* Tells password managers which account the new password belongs to. */}
      <input type="email" autoComplete="username" value={email} hidden readOnly />
      <PasswordField
        {...text('current')}
        label={t('account.currentPassword')}
        autoComplete="current-password"
      />
      <PasswordField
        {...text('next')}
        label={t('auth.reset.newPassword')}
        hint={t('auth.passwordHint')}
        autoComplete="new-password"
      />
      <Button type="submit" variant="secondary" className="justify-self-start" loading={busy}>
        {t('account.changePassword')}
      </Button>
    </form>
  );
}

function SignOut() {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const toast = useToast();
  return (
    <Section title={t('account.signOut')}>
      <p className="-mt-2 text-muted">{t('account.signOutLead')}</p>
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() => {
          void signOut()
            .catch(() => undefined)
            .then(async () => {
              await navigate(`/${lang}`);
              toast(t('account.signedOut'), { tone: 'info' });
            });
        }}
      >
        <Icon name="logout" />
        {t('account.signOut')}
      </Button>
    </Section>
  );
}

/**
 * Deleting asks for the password and is refused while a booking is upcoming (docs/01 A-06). The
 * account is anonymized; past bookings stay in the cinema's records without the customer's details.
 */
function DeleteAccount() {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const bookings = useQuery(bookingsQuery(lang));
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upcoming = bookings.data?.some((b) => b.upcoming) ?? false;

  return (
    <Section title={t('account.delete')}>
      <p className="-mt-2 text-muted">{t('account.deleteLead')}</p>
      {upcoming ? (
        <Alert tone="warning">
          <p>{t('account.deleteBlocked')}</p>
          <Link
            to={`/${lang}/bookings`}
            className={cx(buttonClass({ variant: 'secondary', size: 'sm' }), 'mt-3')}
          >
            {t('confirmation.tickets')}
          </Link>
        </Alert>
      ) : (
        <Button
          variant="danger"
          className="justify-self-start"
          disabled={!bookings.data}
          onClick={() => {
            setPassword('');
            setError(null);
            setOpen(true);
          }}
        >
          <Icon name="trash" />
          {t('account.delete')}
        </Button>
      )}
      <ConfirmFormDialog
        open={open}
        onOpenChange={setOpen}
        icon="trash"
        title={t('deleteAccount.title')}
        description={t('deleteAccount.body')}
        cancelLabel={t('deleteAccount.keep')}
        confirmLabel={t('deleteAccount.confirm')}
        busy={busy}
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem('password');
          if (!password) {
            setError(t('auth.error.required'));
            if (input instanceof HTMLElement) input.focus();
            return;
          }
          setBusy(true);
          apiRequest(deleteMe, { body: { password } })
            .then(
              async () => {
                setOpen(false);
                // The server ended every session; this one ends here too.
                endSession();
                await navigate(`/${lang}`, { replace: true });
                toast(t('deleteAccount.done'), { tone: 'success' });
              },
              (problem: unknown) => {
                setError(
                  t(
                    failure(problem, {
                      INVALID_CREDENTIALS: 'account.passwordWrong',
                      ACCOUNT_HAS_UPCOMING_BOOKINGS: 'account.deleteBlocked',
                    }),
                  ),
                );
                if (input instanceof HTMLElement) input.focus();
              },
            )
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        <input type="email" autoComplete="username" value={user?.email ?? ''} hidden readOnly />
        <PasswordField
          name="password"
          label={t('auth.password')}
          autoComplete="current-password"
          value={password}
          error={error ?? undefined}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(null);
          }}
        />
      </ConfirmFormDialog>
    </Section>
  );
}
