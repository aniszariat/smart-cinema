import { resendVerification, verifyEmail, type Locale } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { cardClass } from '../../components/Card';
import { cx } from '../../components/cx';
import { Icon, type IconName } from '../../components/Icon';
import { Spinner } from '../../components/Spinner';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { useAuth } from './authContext';
import { sendResetLink } from './authRequests';
import { ForgotForm, RegisterForm, ResetForm, ResetLinkSent, SignInForm } from './AuthForms';

/**
 * Full-page account screens (docs/02 §8.1, docs/06 §11): sign in, create an account, forgot and
 * reset password, email confirmation. Pages that need an account show the sign-in page in their
 * place (`RequireAuth`), with a line saying why.
 */

/** Where to go after signing in: a page of this site in this language, never another site. */
function nextPath(search: URLSearchParams, lang: Locale): string {
  const next = search.get('next');
  return next && next.startsWith(`/${lang}/`) && !next.startsWith('//') ? next : `/${lang}`;
}

function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <div className={cx(cardClass, 'grid gap-6 p-6 sm:p-8')}>{children}</div>
    </div>
  );
}

function Heading({ title, lead }: { title: string; lead?: ReactNode }) {
  return (
    <div className="grid gap-2">
      <h1 className="font-display text-h2">{title}</h1>
      {lead && <p className="text-muted">{lead}</p>}
    </div>
  );
}

function Gate({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 rounded-control bg-surface-raised px-3 py-2.5 text-small text-muted">
      <Icon name="lock" size={16} />
      <span>{text}</span>
    </p>
  );
}

/** A result page: an icon, what happened, and the next step. */
function StatusCard({
  icon,
  tone,
  title,
  children,
  actions,
}: {
  icon: IconName;
  tone?: 'success' | 'warning';
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [title]);
  return (
    <AuthCard>
      <div className="grid justify-items-center gap-3 text-center">
        <span
          className={cx(
            'grid size-12 place-items-center rounded-full bg-surface-raised',
            tone === 'success' && 'text-success',
            tone === 'warning' && 'text-warning',
          )}
        >
          <Icon name={icon} />
        </span>
        <h1 ref={heading} tabIndex={-1} className="font-display text-h2 outline-none">
          {title}
        </h1>
        <div className="grid gap-2 text-muted">{children}</div>
      </div>
      <div className="grid gap-2">{actions}</div>
    </AuthCard>
  );
}

export function SignInPage({
  mode = 'signIn',
  gate,
}: {
  mode?: 'signIn' | 'register';
  /** Shown in place of a page that needs an account: why, and no redirect afterwards. */
  gate?: string;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const register = mode === 'register';
  const title = register ? t('auth.page.registerTitle') : t('header.signIn');
  useDocumentTitle(title);
  const next = nextPath(search, lang);
  const query = search.get('next') ? `?next=${encodeURIComponent(next)}` : '';

  if (!gate && auth.status === 'signedIn') return <Navigate to={next} replace />;

  const done = (email: string) => {
    toast(register ? t('auth.welcome', { email }) : t('auth.signedIn', { email }), {
      tone: 'success',
    });
    if (!gate) void navigate(next, { replace: true });
  };
  const footer = (
    <p className="text-center text-muted">
      {register ? t('auth.page.toSignIn') : t('auth.page.toRegister')}{' '}
      <Link
        to={`/${lang}/auth/${register ? 'signin' : 'register'}${query}`}
        className="font-semibold text-link underline-offset-2 hover:underline"
      >
        {register ? t('auth.page.toSignInLink') : t('auth.page.toRegisterLink')}
      </Link>
    </p>
  );

  return (
    <AuthCard>
      {gate && <Gate text={gate} />}
      <Heading
        title={title}
        lead={register ? t('auth.page.registerLead') : t('auth.page.signInLead')}
      />
      {register ? (
        <RegisterForm
          submitLabel={t('auth.page.registerTitle')}
          onDone={(user) => {
            done(user.email);
          }}
          footer={footer}
        />
      ) : (
        <SignInForm
          submitLabel={t('header.signIn')}
          onDone={(user) => {
            done(user.email);
          }}
          onForgot={(email) => {
            void navigate(`/${lang}/auth/forgot`, { state: { email } });
          }}
          footer={footer}
        />
      )}
    </AuthCard>
  );
}

export function RegisterPage() {
  return <SignInPage mode="register" />;
}

/** A page that needs an account: the sign-in page in its place until the visitor signs in. */
export function RequireAuth({ gate, children }: { gate: string; children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === 'loading') {
    return (
      <div className="grid min-h-[50vh] place-items-center text-muted">
        <Spinner size={28} />
      </div>
    );
  }
  return auth.status === 'signedIn' ? children : <SignInPage gate={gate} />;
}

export function ForgotPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const location = useLocation();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useDocumentTitle(t('auth.recover.title'));
  const state = location.state as { email?: unknown } | null;
  const initialEmail = typeof state?.email === 'string' ? state.email : '';
  const back = (
    <Link to={`/${lang}/auth/signin`} className={buttonClass({ variant: 'ghost', block: true })}>
      {t('auth.backToSignIn')}
    </Link>
  );

  if (sentTo) {
    return (
      <StatusCard
        icon="mail"
        title={t('auth.recover.sentTitle')}
        actions={
          <>
            <Button
              block
              loading={busy}
              onClick={() => {
                setBusy(true);
                sendResetLink(sentTo, lang)
                  .then(
                    () => {
                      toast(t('auth.recover.sentAgain'), { tone: 'success' });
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
              {t('auth.recover.sendAgain')}
            </Button>
            {back}
          </>
        }
      >
        <ResetLinkSent address={sentTo} />
      </StatusCard>
    );
  }
  return (
    <AuthCard>
      <Heading title={t('auth.recover.title')} />
      <ForgotForm initialEmail={initialEmail} onSent={setSentTo} />
      <p className="text-center">
        <Link
          to={`/${lang}/auth/signin`}
          className="font-semibold text-link underline-offset-2 hover:underline"
        >
          {t('auth.backToSignIn')}
        </Link>
      </p>
    </AuthCard>
  );
}

export function ResetPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const [search] = useSearchParams();
  const token = search.get('token') ?? '';
  const [state, setState] = useState<'form' | 'done' | 'expired'>(token ? 'form' : 'expired');
  useDocumentTitle(t('auth.reset.title'));

  if (state === 'done') {
    return (
      <StatusCard
        icon="check"
        tone="success"
        title={t('auth.reset.done')}
        actions={
          <Link
            to={`/${lang}/auth/signin`}
            className={buttonClass({ variant: 'primary', block: true })}
          >
            {t('header.signIn')}
          </Link>
        }
      >
        <p>{t('auth.reset.doneBody')}</p>
      </StatusCard>
    );
  }
  if (state === 'expired') {
    return (
      <StatusCard
        icon="clock"
        tone="warning"
        title={t('auth.linkExpired')}
        actions={
          <Link
            to={`/${lang}/auth/forgot`}
            className={buttonClass({ variant: 'primary', block: true })}
          >
            {t('auth.newLink')}
          </Link>
        }
      >
        <p>{t('auth.reset.expiredBody')}</p>
      </StatusCard>
    );
  }
  return (
    <AuthCard>
      <Heading title={t('auth.reset.title')} />
      <ResetForm
        token={token}
        onDone={() => {
          // Resetting signs out every session, this one included (docs/02 §5.4).
          if (auth.user) void auth.signOut().catch(() => undefined);
          setState('done');
        }}
        onExpired={() => {
          setState('expired');
        }}
      />
    </AuthCard>
  );
}

export function VerifyPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const [search] = useSearchParams();
  const token = search.get('token') ?? '';
  useDocumentTitle(t('auth.verify.done'));
  // One request per link, however often the page renders: a link works once.
  const result = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => apiRequest(verifyEmail, { body: { token }, auth: false }).then(() => true),
    enabled: token !== '',
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const { user, setUser } = auth;
  useEffect(() => {
    if (result.isSuccess && user && !user.emailVerified) setUser({ ...user, emailVerified: true });
  }, [result.isSuccess, user, setUser]);

  if (token && result.isPending) {
    return (
      <AuthCard>
        <p className="flex items-center justify-center gap-2 text-muted" role="status">
          <Spinner size={20} />
          {t('auth.verify.checking')}
        </p>
      </AuthCard>
    );
  }
  if (token && result.isSuccess) {
    return (
      <StatusCard
        icon="check"
        tone="success"
        title={t('auth.verify.done')}
        actions={
          <Link to={`/${lang}/films`} className={buttonClass({ variant: 'primary', block: true })}>
            {t('auth.findFilm')}
          </Link>
        }
      >
        <p>
          {user ? t('auth.verify.doneBody', { email: user.email }) : t('auth.verify.doneBodyGuest')}
        </p>
      </StatusCard>
    );
  }
  const linkGone =
    !token || (result.error instanceof ApiError && result.error.code === 'LINK_INVALID');
  return (
    <StatusCard
      icon={linkGone ? 'clock' : 'alert'}
      tone="warning"
      title={linkGone ? t('auth.linkExpired') : t('auth.error.generic')}
      actions={user ? <ResendButton block /> : <SignInLink />}
    >
      {linkGone && <p>{t('auth.verify.expiredBody')}</p>}
    </StatusCard>
  );
}

function SignInLink() {
  const { t } = useTranslation();
  const lang = useLocale();
  return (
    <Link to={`/${lang}/auth/signin`} className={buttonClass({ variant: 'primary', block: true })}>
      {t('auth.verify.signIn')}
    </Link>
  );
}

/** Sends the confirmation link again to the signed-in customer. */
export function ResendButton({ block = false, size }: { block?: boolean; size?: 'sm' }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={block ? 'primary' : 'secondary'}
      size={size}
      block={block}
      loading={busy}
      onClick={() => {
        setBusy(true);
        resendLink(lang)
          .then(
            () => {
              toast(t('auth.linkSent', { email: auth.user?.email ?? '' }), { tone: 'success' });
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
      {block ? t('auth.newLink') : t('auth.banner.resend')}
    </Button>
  );
}

function resendLink(lang: Locale): Promise<void> {
  return apiRequest(resendVerification, { language: lang });
}
