import { resetPassword, type Me } from '@smart-cinema/shared';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Checkbox, PasswordField, TextField } from '../../components/Field';
import { ApiError, apiRequest } from '../../lib/api';
import { useAuth } from './authContext';
import { sendResetLink } from './authRequests';
import { accepted, currentPassword, email, newPassword, personName } from './formRules';
import { useForm } from './useForm';

/**
 * The account forms (docs/06 §11), used in the sign-in sheet and on the full pages: blur-first
 * checks, then the server's answer. A refused sign-in says the same for a wrong email or password.
 */

type T = (key: string) => string;

function errorText(t: T, key: string | undefined): string | undefined {
  return key === undefined ? undefined : t(key);
}

/** The server's refusal above the form, focused so screen readers read it at once. */
function useFormAlert() {
  const [message, setMessage] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const show = (text: string) => {
    setMessage(text);
    requestAnimationFrame(() => ref.current?.focus());
  };
  const node = message && (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <Alert tone="danger" role="alert">
        {message}
      </Alert>
    </div>
  );
  return {
    show,
    clear: () => {
      setMessage(null);
    },
    node,
  };
}

function failure(error: unknown, known: Partial<Record<string, string>>): string {
  if (error instanceof ApiError) return known[error.code] ?? 'auth.error.generic';
  return 'auth.error.generic';
}

export function SignInForm({
  submitLabel,
  onDone,
  onForgot,
  footer,
}: {
  submitLabel: string;
  onDone: (user: Me) => void;
  onForgot: (email: string) => void;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const auth = useAuth();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm({ email, password: currentPassword }, { email: '', password: '' });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        const values = form.submit(event);
        if (!values) return;
        alert.clear();
        setBusy(true);
        auth
          .signIn(String(values.email), String(values.password))
          .then(onDone, (error: unknown) => {
            alert.show(t(failure(error, { INVALID_CREDENTIALS: 'auth.error.credentials' })));
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      <TextField
        {...form.field('email')}
        label={t('auth.email')}
        error={errorText(t, form.field('email').error)}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={String(form.values.email)}
        onChange={(event) => {
          form.set('email', event.target.value);
        }}
      />
      <PasswordField
        {...form.field('password')}
        label={t('auth.password')}
        error={errorText(t, form.field('password').error)}
        autoComplete="current-password"
        value={String(form.values.password)}
        onChange={(event) => {
          form.set('password', event.target.value);
        }}
      />
      <button
        type="button"
        onClick={() => {
          onForgot(String(form.values.email).trim());
        }}
        className="min-h-11 cursor-pointer justify-self-start text-link underline-offset-2 hover:underline"
      >
        {t('auth.forgot')}
      </button>
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {submitLabel}
      </Button>
      {footer}
    </form>
  );
}

export function RegisterForm({
  submitLabel,
  onDone,
  footer,
}: {
  submitLabel: string;
  onDone: (user: Me) => void;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm(
    { firstName: personName, lastName: personName, email, password: newPassword, terms: accepted },
    { firstName: '', lastName: '', email: '', password: '', terms: false },
  );
  const text = (key: 'firstName' | 'lastName' | 'email' | 'password') => ({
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
        auth
          .register({
            firstName: String(values.firstName).trim(),
            lastName: String(values.lastName).trim(),
            email: String(values.email).trim().toLowerCase(),
            password: String(values.password),
            language: lang,
          })
          .then(onDone, (error: unknown) => {
            alert.show(t(failure(error, { EMAIL_TAKEN: 'auth.error.taken' })));
          })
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
      <TextField
        {...text('email')}
        label={t('auth.email')}
        type="email"
        inputMode="email"
        autoComplete="email"
      />
      <PasswordField
        {...text('password')}
        label={t('auth.password')}
        hint={t('auth.passwordHint')}
        autoComplete="new-password"
      />
      <Checkbox
        {...form.field('terms')}
        error={errorText(t, form.field('terms').error)}
        label={t('auth.terms')}
        checked={form.values.terms === true}
        onChange={(event) => {
          form.set('terms', event.target.checked);
        }}
      />
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {submitLabel}
      </Button>
      {footer}
    </form>
  );
}

/** Asks for a reset link; the answer is the same whether or not the email has an account. */
export function ForgotForm({
  initialEmail = '',
  onSent,
}: {
  initialEmail?: string;
  onSent: (email: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm({ email }, { email: initialEmail });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        const values = form.submit(event);
        if (!values) return;
        const address = String(values.email).trim().toLowerCase();
        alert.clear();
        setBusy(true);
        sendResetLink(address, lang)
          .then(
            () => {
              onSent(address);
            },
            () => {
              alert.show(t('auth.error.generic'));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <p className="text-muted">{t('auth.recover.lead')}</p>
      {alert.node}
      <TextField
        {...form.field('email')}
        label={t('auth.email')}
        error={errorText(t, form.field('email').error)}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={String(form.values.email)}
        onChange={(event) => {
          form.set('email', event.target.value);
        }}
      />
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {t('auth.recover.send')}
      </Button>
    </form>
  );
}

/** "Check your email": what was sent and how to get it again. */
export function ResetLinkSent({ address }: { address: string }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-2">
      <p>{t('auth.recover.sentBody', { email: address })}</p>
      <p className="text-small text-muted">{t('auth.recover.sentHint')}</p>
    </div>
  );
}

/** A new password from a reset link. */
export function ResetForm({
  token,
  onDone,
  onExpired,
}: {
  token: string;
  onDone: () => void;
  onExpired: () => void;
}) {
  const { t } = useTranslation();
  const alert = useFormAlert();
  const [busy, setBusy] = useState(false);
  const form = useForm({ password: newPassword }, { password: '' });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        const values = form.submit(event);
        if (!values) return;
        alert.clear();
        setBusy(true);
        apiRequest(resetPassword, {
          body: { token, password: String(values.password) },
          auth: false,
        })
          .then(onDone, (error: unknown) => {
            if (error instanceof ApiError && error.code === 'LINK_INVALID') onExpired();
            else alert.show(t('auth.error.generic'));
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      <PasswordField
        {...form.field('password')}
        label={t('auth.reset.newPassword')}
        hint={t('auth.passwordHint')}
        error={errorText(t, form.field('password').error)}
        autoComplete="new-password"
        value={String(form.values.password)}
        onChange={(event) => {
          form.set('password', event.target.value);
        }}
      />
      <Button type="submit" variant="primary" size="lg" block loading={busy}>
        {t('auth.reset.save')}
      </Button>
    </form>
  );
}
