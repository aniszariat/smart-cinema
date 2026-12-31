import { useQuery } from '@tanstack/react-query';
import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';

import { fullName, initials, useSignOut } from '../../../app/account';
import { LANGUAGES, languageName, useLocale, useSwitchLanguage } from '../../../app/language';
import { ThemeToggle } from '../../../app/ThemeToggle';
import { cx } from '../../../components/cx';
import { inputClass } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { IconButton } from '../../../components/IconButton';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '../../../components/Menu';
import { useAdminT } from '../i18n';
import { adminCinemasQuery } from '../queries';
import { useAdminScope } from '../scope';

const selectClass = cx(inputClass, 'h-11 w-auto cursor-pointer appearance-none pe-9 font-medium');

/** A native select with its chevron, as in the approved top bar. */
function Select({
  label,
  labelClass,
  icon,
  className,
  ...props
}: ComponentProps<'select'> & {
  label: string;
  /** Hides the text on narrow screens (it stays the select's accessible name). */
  labelClass?: string;
  /** Drawn where the text is hidden, such as the language's globe. */
  icon?: ReactNode;
}) {
  return (
    <label className={cx('flex items-center gap-2.5', className)}>
      {icon}
      <span className={cx('text-small text-muted', labelClass)}>{label}</span>
      <span className="relative">
        <select {...props} className={cx(selectClass, 'min-w-0')} />
        <Icon
          name="chevron-down"
          size={18}
          className="pointer-events-none absolute end-3 top-3 text-muted"
        />
      </span>
    </label>
  );
}

/** Super admins pick the cinema every page shows; managers see theirs. */
function CinemaScope() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { isSuper, user, cinemaId, setCinemaId } = useAdminScope();
  const cinemas = useQuery({ ...adminCinemasQuery(lang), enabled: isSuper }).data?.cinemas;

  if (!isSuper) {
    return (
      <div className="flex min-h-11 items-center gap-2.5">
        <Icon name="building" size={20} className="text-muted" />
        <span className="grid">
          <span className="text-caption text-muted">{t('topbar.yourCinema')}</span>
          <span className="text-small font-semibold">{user.cinema?.name}</span>
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2.5">
      <Icon name="building" size={20} className="text-muted max-sm:hidden" />
      <Select
        label={t('topbar.cinema')}
        labelClass="max-sm:sr-only"
        value={cinemaId ?? ''}
        onChange={(event) => {
          setCinemaId(event.target.value || undefined);
        }}
        className="[&_select]:min-w-50"
      >
        <option value="">{t('topbar.allCinemas')}</option>
        {cinemas?.map((cinema) => (
          <option key={cinema.id} value={cinema.id}>
            {cinema.isActive ? cinema.name : t('topbar.inactive', { name: cinema.name })}
          </option>
        ))}
        {/* The saved choice stays readable while the list loads. */}
        {!cinemas && cinemaId && <option value={cinemaId}>…</option>}
      </Select>
    </div>
  );
}

function LanguageSelect() {
  const { t } = useAdminT();
  const lang = useLocale();
  const switchLanguage = useSwitchLanguage();
  return (
    <Select
      label={t('topbar.language')}
      labelClass="max-xl:sr-only"
      icon={<Icon name="globe" size={20} className="text-muted xl:hidden" />}
      value={lang}
      onChange={(event) => {
        const next = LANGUAGES.find((l) => l === event.target.value);
        if (next && next !== lang) switchLanguage(next);
      }}
    >
      {LANGUAGES.map((l) => (
        <option key={l} value={l} lang={l}>
          {languageName(l)}
        </option>
      ))}
    </Select>
  );
}

function AccountMenu() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { user, role } = useAdminScope();
  const signOut = useSignOut();
  const name = fullName(user);
  const roleLabel = t(`role.${role}`);
  return (
    <Menu>
      <MenuTrigger
        aria-label={t('account.menu', { name, role: roleLabel })}
        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-border ps-1 pe-3 text-start text-text hover:bg-hover"
      >
        <span
          aria-hidden="true"
          dir="ltr"
          className="grid size-9 place-items-center rounded-full bg-primary text-[0.8125rem] font-semibold text-white"
        >
          {initials(user)}
        </span>
        <span className="grid max-md:sr-only">
          <span className="text-small font-semibold">{name}</span>
          <span className="text-caption text-muted">{roleLabel}</span>
        </span>
      </MenuTrigger>
      <MenuContent className="min-w-64">
        <p className="grid gap-0.5 px-3 py-2">
          <strong className="truncate">{name}</strong>
          <span className="truncate text-small text-muted">{user.email}</span>
        </p>
        <MenuSeparator />
        <MenuItem asChild className="justify-start">
          <Link to={`/${lang}`} className="text-text no-underline">
            <Icon name="external" />
            {t('account.site')}
          </Link>
        </MenuItem>
        <MenuItem className="justify-start" onSelect={signOut}>
          <Icon name="logout" />
          {t('account.signOut')}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** The back office's top bar (the approved D3 design). Under 1024 px it also opens the menu. */
export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { t } = useAdminT();
  return (
    <header className="sticky top-0 z-20 flex min-h-18 flex-wrap items-center gap-x-6 gap-y-3 border-b border-border bg-bg px-4 py-3 sm:px-6 lg:px-8">
      <IconButton
        icon="menu"
        label={t('nav.open')}
        aria-haspopup="dialog"
        className="-ms-2 lg:hidden"
        onClick={onOpenMenu}
      />
      <CinemaScope />
      <div className="ms-auto flex items-center gap-3">
        <LanguageSelect />
        <ThemeToggle className="border border-border-strong" />
        <AccountMenu />
      </div>
    </header>
  );
}
