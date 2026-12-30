import './i18n';

import { scanTicket, type Me, type ScanResult } from '@smart-cinema/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { useSignOut } from '../../app/account';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { LanguageMenu } from '../../app/LanguageMenu';
import { PageLoading } from '../../app/PageLoading';
import { Alert } from '../../components/Alert';
import { buttonClass } from '../../components/buttonClass';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { IconButton } from '../../components/IconButton';
import { LogoMark } from '../../components/Logo';
import { Tooltip } from '../../components/Tooltip';
import { apiRequest } from '../../lib/api';
import { AdminNotice } from '../admin/shell/AdminNotice';
import { useMinute } from '../admin/showtimes/clock';
import { SignInPage } from '../auth/AuthPages';
import { useAuth } from '../auth/authContext';
import { CameraView } from './CameraView';
import { useScannerT } from './i18n';
import { LookupScreen } from './LookupScreen';
import { ResultScreen } from './ResultScreen';
import { isolate, lastScan, toneOf, type Tone } from './words';

/** After "Scan the next ticket", the ticket just checked may still be in view: it waits this long. */
const REPEAT_PAUSE_MS = 3000;
/** After a failed request, the same code is tried again once this has passed. */
const RETRY_PAUSE_MS = 2500;

/**
 * The ticket scanner at `/:lang/staff/scan` (docs/01 §5.9, the approved D3 door staff screens), on
 * phones first. Door staff, managers and super admins use it; signed out, the staff sign-in takes
 * its place, and customers are told it's for staff. Loaded only when opened (docs/02 §8.2).
 */
export function ScannerPage() {
  const { t } = useScannerT();
  const lang = useLocale();
  const auth = useAuth();
  useDocumentTitle(t('title'));

  if (auth.status === 'loading') return <PageLoading />;
  if (!auth.user) return <SignInPage gate={t('gate.signIn')} staff />;
  if (auth.user.role === 'customer') {
    return (
      <AdminNotice
        icon="lock"
        title={t('gate.customerTitle')}
        action={
          <Link to={`/${lang}`} className={buttonClass({ variant: 'secondary', block: true })}>
            {t('gate.toSite')}
          </Link>
        }
      >
        {t('gate.customerBody')}
      </AdminNotice>
    );
  }
  return <Scanner user={auth.user} />;
}

type Screen =
  { kind: 'camera' } | { kind: 'lookup' } | { kind: 'result'; result: ScanResult; buzz: boolean };

/** The camera, the reference lookup and the result screen, one at a time in place. */
function Scanner({ user }: { user: Me }) {
  const { t } = useScannerT();
  const lang = useLocale();
  const [screen, setScreen] = useState<Screen>({ kind: 'camera' });
  const [last, setLast] = useState<{ result: ScanResult; at: string } | null>(null);
  const [failed, setFailed] = useState(false);
  /** A code the camera keeps seeing that shouldn't be sent again yet. */
  const pause = useRef<{ code: string; until: number } | null>(null);

  const cinema = user.cinema?.name ?? null;
  const place = cinema ?? t('allCinemas');

  const scan = useMutation({
    mutationFn: (code: string) => apiRequest(scanTicket, { body: { code }, language: lang }),
  });

  const show = (result: ScanResult, kept: boolean) => {
    if (kept) setLast({ result, at: new Date().toISOString() });
    setScreen({ kind: 'result', result, buzz: true });
  };

  const onCode = (code: string) => {
    const paused = pause.current;
    if (scan.isPending || (paused?.code === code && Date.now() < paused.until)) return;
    // Until the camera comes back, this ticket is answered.
    pause.current = { code, until: Number.POSITIVE_INFINITY };
    setFailed(false);
    scan.mutate(code, {
      onSuccess: (result) => {
        show(result, true);
      },
      onError: () => {
        setFailed(true);
        pause.current = { code, until: Date.now() + RETRY_PAUSE_MS };
      },
    });
  };

  const toCamera = () => {
    const paused = pause.current;
    if (paused) pause.current = { code: paused.code, until: Date.now() + REPEAT_PAUSE_MS };
    setFailed(false);
    setScreen({ kind: 'camera' });
  };
  const toLookup = () => {
    setScreen({ kind: 'lookup' });
  };

  if (screen.kind === 'result') {
    return (
      <ResultScreen
        result={screen.result}
        place={place}
        buzz={screen.buzz}
        onNext={toCamera}
        onLookup={toLookup}
      />
    );
  }
  if (screen.kind === 'lookup') {
    return (
      <LookupScreen
        place={place}
        cinema={cinema}
        onBack={toCamera}
        onCheckedIn={(result) => {
          show(result, true);
        }}
        onWhy={(result) => {
          show(result, false);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text">
      <ScannerHeader user={user} place={place} />
      <CameraView onCode={onCode} checking={scan.isPending} />
      <div className="border-t border-border px-4 pt-4 pb-6">
        <div className="mx-auto grid w-full max-w-md gap-3">
          {failed && (
            <Alert tone="danger" role="alert">
              {t('camera.error')}
            </Alert>
          )}
          {last && (
            <LastScan
              result={last.result}
              at={last.at}
              onOpen={() => {
                setScreen({ kind: 'result', result: last.result, buzz: false });
              }}
            />
          )}
          <button
            type="button"
            onClick={toLookup}
            className={cx(
              buttonClass({ variant: 'secondary', size: 'lg', block: true }),
              'rounded-card font-semibold',
            )}
          >
            <Icon name="ticket" />
            {t('typeReference')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ScannerHeader({ user, place }: { user: Me; place: string }) {
  const { t } = useScannerT();
  const lang = useLocale();
  const signOut = useSignOut();
  const heading = useRef<HTMLHeadingElement>(null);
  // Back from a result or the lookup, the focus starts at the top of the camera screen again.
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);
  const backOffice = t('backOffice');
  return (
    <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <LogoMark size={28} />
        <div className="min-w-0">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-[1.125rem] leading-[calc(1.375rem*var(--lh))] font-semibold outline-none"
          >
            {t('title')}
          </h1>
          <p className="truncate text-caption text-muted">
            {t('place', {
              cinema: isolate(place),
              name: isolate(`${user.firstName} ${user.lastName}`),
            })}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        <LanguageMenu />
        {user.role !== 'door_staff' && (
          <Tooltip content={backOffice}>
            <Link
              to={`/${lang}/admin`}
              aria-label={backOffice}
              className="inline-grid size-11 place-items-center rounded-control text-text hover:bg-hover"
            >
              <Icon name="dashboard" />
            </Link>
          </Tooltip>
        )}
        <IconButton icon="logout" label={t('signOut')} onClick={signOut} />
      </div>
    </header>
  );
}

const DOT: Record<Tone, { background: string; icon: 'check' | 'alert' | 'close' }> = {
  valid: { background: 'bg-scan-valid', icon: 'check' },
  used: { background: 'bg-scan-used', icon: 'alert' },
  refused: { background: 'bg-scan-refused', icon: 'close' },
};

/** The last answer, so a door person can look again after the customer walked on. */
function LastScan({ result, at, onOpen }: { result: ScanResult; at: string; onOpen: () => void }) {
  const { t } = useScannerT();
  const locale = useLocale();
  const now = new Date(useMinute());
  const { title, detail } = lastScan(result, at, { t, locale, now });
  const dot = DOT[toneOf(result.result)];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex cursor-pointer items-center gap-3 rounded-card border border-border bg-surface px-3 py-2.5 text-start hover:bg-hover"
    >
      <span
        aria-hidden="true"
        className={cx(
          'grid size-8 shrink-0 place-items-center rounded-full text-white',
          dot.background,
        )}
      >
        <Icon name={dot.icon} size={18} />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="text-small font-semibold">{title}</span>
        <span className="num truncate text-caption text-muted">{detail}</span>
        <span className="sr-only">{t('last.open')}</span>
      </span>
    </button>
  );
}
