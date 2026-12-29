import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { Checkbox, PasswordField, TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/Tabs';
import { formatCountdown, WARNING_SECONDS } from '../booking/countdown';
import { useHold, useSecondsLeft } from '../booking/hold';
import type { AuthTab } from './authSheetContext';
import { accepted, currentPassword, email, newPassword, personName } from './formRules';
import { useForm } from './useForm';

/**
 * Sign in or create an account, over the page (docs/01 P-02). Held seats and their timer are kept.
 * The forms check what is typed; signing in itself arrives with customer accounts (phase F2).
 */
export function AuthSheet({
  open,
  tab,
  onOpenChange,
  onTabChange,
  onCloseAutoFocus,
}: {
  open: boolean;
  tab: AuthTab;
  onOpenChange: (open: boolean) => void;
  onTabChange: (tab: AuthTab) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState(false);
  const later = () => {
    setNotice(true);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setNotice(false);
        onOpenChange(next);
      }}
      title={t('auth.title')}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <KeepLine />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setNotice(false);
          onTabChange(value as AuthTab);
        }}
      >
        <TabsList className="mt-0 mb-5">
          <TabsTrigger value="signIn">{t('auth.signIn')}</TabsTrigger>
          <TabsTrigger value="register">{t('auth.register')}</TabsTrigger>
        </TabsList>
        <TabsContent value="signIn">
          <SignInForm onDone={later} notice={notice && <Later />} />
        </TabsContent>
        <TabsContent value="register">
          <RegisterForm onDone={later} notice={notice && <Later />} />
        </TabsContent>
      </Tabs>
    </Sheet>
  );
}

/** Accounts open in phase F2; until then a valid form says so. */
function Later() {
  const { t } = useTranslation();
  return <Alert role="status">{t('auth.later')}</Alert>;
}

/** "Your seats are held. 7:42 left." while the visitor has seats. */
function KeepLine() {
  const { deadline } = useHold();
  return deadline === null ? null : <KeepCountdown deadline={deadline} />;
}

function KeepCountdown({ deadline }: { deadline: number }) {
  const { t } = useTranslation();
  const seconds = useSecondsLeft(deadline);
  return (
    <p
      className={cx(
        'flex items-center gap-2 rounded-control bg-surface px-3 py-2.5 text-small',
        seconds <= WARNING_SECONDS ? 'text-warning' : 'text-muted',
      )}
    >
      <Icon name="clock" size={16} />
      <span className="num">{t('auth.keep', { time: formatCountdown(seconds) })}</span>
    </p>
  );
}

function SignInForm({ onDone, notice }: { onDone: () => void; notice: ReactNode }) {
  const { t } = useTranslation();
  const form = useForm({ email, password: currentPassword }, { email: '', password: '' });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        if (form.submit(event)) onDone();
      }}
    >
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
        onClick={onDone}
        className="min-h-11 cursor-pointer justify-self-start text-link underline-offset-2 hover:underline"
      >
        {t('auth.forgot')}
      </button>
      {notice}
      <Button type="submit" variant="primary" size="lg" block>
        {t('auth.submitSignIn')}
      </Button>
    </form>
  );
}

function RegisterForm({ onDone, notice }: { onDone: () => void; notice: ReactNode }) {
  const { t } = useTranslation();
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
        if (form.submit(event)) onDone();
      }}
    >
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
      {notice}
      <Button type="submit" variant="primary" size="lg" block>
        {t('auth.submitRegister')}
      </Button>
    </form>
  );
}

function errorText(t: (key: string) => string, key: string | undefined): string | undefined {
  return key === undefined ? undefined : t(key);
}
