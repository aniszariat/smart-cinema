import type { Me } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Icon } from '../components/Icon';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '../components/Menu';
import { accountLinks, fullName, initials, useSignOut } from './account';
import { useLocale } from './language';

/** Name and email at the top of the account menus. */
export function AccountIdentity({ user }: { user: Me }) {
  return (
    <p className="grid gap-0.5 px-3 py-2">
      <strong className="truncate">{fullName(user)}</strong>
      <span className="truncate text-small text-muted">{user.email}</span>
    </p>
  );
}

/** Header account button (initials) and its menu, on wide screens. */
export function AccountMenu({ user }: { user: Me }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const signOut = useSignOut();
  return (
    <Menu>
      <MenuTrigger
        aria-label={t('account.menu', { name: fullName(user) })}
        className="ms-1.5 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-control px-1.5 text-text hover:bg-hover"
      >
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-primary text-small font-semibold text-white"
        >
          {initials(user)}
        </span>
        <Icon name="chevron-down" size={16} />
      </MenuTrigger>
      <MenuContent className="min-w-60">
        <AccountIdentity user={user} />
        <MenuSeparator />
        {accountLinks(user).map((link) => (
          <MenuItem key={link.page} asChild className="justify-start">
            <Link to={`/${lang}/${link.page}`} className="text-text no-underline">
              <Icon name={link.icon} />
              {t(link.label)}
            </Link>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem className="justify-start" onSelect={signOut}>
          <Icon name="logout" />
          {t('account.signOut')}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
