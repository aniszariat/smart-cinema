import type { Me } from '@smart-cinema/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/Tabs';
import { useToast } from '../../components/toastContext';
import { formatCountdown, WARNING_SECONDS } from '../booking/countdown';
import { useHold, useSecondsLeft } from '../booking/hold';
import { ForgotForm, RegisterForm, ResetLinkSent, SignInForm } from './AuthForms';
import { sendResetLink } from './authRequests';
import type { AuthTab } from './authSheetContext';

export type SheetView = AuthTab | 'forgot';

/**
 * Sign in or create an account over the page (docs/01 P-02, docs/06 §11). Held seats and their timer
 * are kept, and so is a forgotten password: the reset link is asked for inside the sheet.
 */
export function AuthSheet({
  open,
  view,
  note,
  onOpenChange,
  onViewChange,
  onSignedIn,
  onCloseAutoFocus,
}: {
  open: boolean;
  view: SheetView;
  note: string | undefined;
  onOpenChange: (open: boolean) => void;
  onViewChange: (view: SheetView) => void;
  onSignedIn: (user: Me, how: AuthTab) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const [forgotEmail, setForgotEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const forgot = view === 'forgot';
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setSentTo(null);
        onOpenChange(next);
      }}
      title={forgot ? t('auth.recover.title') : t('auth.title')}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {note ? <NoteLine text={note} /> : <KeepLine />}
      {forgot ? (
        <div className="grid gap-4">
          {sentTo ? (
            <SentAgain address={sentTo} />
          ) : (
            <ForgotForm initialEmail={forgotEmail} onSent={setSentTo} />
          )}
          <button
            type="button"
            onClick={() => {
              setSentTo(null);
              onViewChange('signIn');
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 justify-self-start text-link underline-offset-2 hover:underline"
          >
            <Icon name="arrow-start" size={16} />
            {t('auth.backToSignIn')}
          </button>
        </div>
      ) : (
        <Tabs
          value={view}
          onValueChange={(value) => {
            onViewChange(value as AuthTab);
          }}
        >
          <TabsList className="mt-0 mb-5">
            <TabsTrigger value="signIn">{t('auth.signIn')}</TabsTrigger>
            <TabsTrigger value="register">{t('auth.register')}</TabsTrigger>
          </TabsList>
          <TabsContent value="signIn">
            <SignInForm
              submitLabel={t('auth.submitSignIn')}
              onDone={(user) => {
                onSignedIn(user, 'signIn');
              }}
              onForgot={(address) => {
                setForgotEmail(address);
                onViewChange('forgot');
              }}
            />
          </TabsContent>
          <TabsContent value="register">
            <RegisterForm
              submitLabel={t('auth.submitRegister')}
              onDone={(user) => {
                onSignedIn(user, 'register');
              }}
            />
          </TabsContent>
        </Tabs>
      )}
    </Sheet>
  );
}

/** The link went out; it can be sent again from here. */
function SentAgain({ address }: { address: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-4">
      <ResetLinkSent address={address} />
      <Button
        className="justify-self-start"
        loading={busy}
        onClick={() => {
          setBusy(true);
          sendResetLink(address, lang)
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
    </div>
  );
}

function NoteLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 rounded-control bg-surface px-3 py-2.5 text-small text-muted">
      <Icon name="info" size={16} />
      <span>{text}</span>
    </p>
  );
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
