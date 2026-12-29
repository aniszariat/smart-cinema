import { useTranslation } from 'react-i18next';

import { Icon } from '../../components/Icon';
import { useAuth } from './authContext';
import { ResendButton } from './ResendButton';

/**
 * "Confirm your email" on My tickets, the account and the confirmation page (docs/01 BR-11): the
 * first booking doesn't need it, later bookings do.
 */
export function VerifyBanner({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user || user.emailVerified) return null;
  return (
    <div
      className={`flex flex-wrap items-start gap-3 rounded-card border border-border-strong bg-surface p-4 ${className ?? ''}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-raised text-link">
        <Icon name="mail" />
      </span>
      <div className="grid min-w-[12rem] flex-1 gap-1">
        <strong>{t('auth.banner.title')}</strong>
        <p className="text-small text-muted">{t('auth.banner.body', { email: user.email })}</p>
      </div>
      <ResendButton size="sm" />
    </div>
  );
}
