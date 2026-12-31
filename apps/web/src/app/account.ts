import type { Me } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import type { IconName } from '../components/Icon';
import { useToast } from '../components/toastContext';
import { useAuth } from '../features/auth/authContext';

const ACCOUNT_LINKS: readonly { page: string; icon: IconName; label: string }[] = [
  { page: 'bookings', icon: 'ticket', label: 'nav.tickets' },
  { page: 'watchlist', icon: 'bookmark', label: 'nav.watchlist' },
  { page: 'account', icon: 'user', label: 'nav.account' },
];

/**
 * The account's pages, in the account menu and the phone menu (docs/06 §11). Staff accounts don't
 * keep a watchlist (docs/02 §5), so they get no link to one.
 */
export function accountLinks(user: Me) {
  return ACCOUNT_LINKS.filter((link) => link.page !== 'watchlist' || user.role === 'customer');
}

export function fullName(user: Me): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** Signs out and says so. */
export function useSignOut(): () => void {
  const { t } = useTranslation();
  const auth = useAuth();
  const toast = useToast();
  return () => {
    void auth
      .signOut()
      .catch(() => undefined)
      .then(() => {
        toast(t('account.signedOut'), { tone: 'info' });
      });
  };
}

export function initials(user: Me): string {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toLocaleUpperCase();
}
