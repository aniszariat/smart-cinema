import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { useAuthSheet } from '../features/auth/authSheetContext';
import { LANGUAGES, languageName, useLocale, useSwitchLanguage } from './language';
import { useTheme } from './preferences';

/** Phone menu (under 768 px): pages, language and theme in a bottom sheet. */
export function MobileMenu({ className }: { className?: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const switchLanguage = useSwitchLanguage();
  const [theme, setTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const auth = useAuthSheet();
  const close = () => {
    setOpen(false);
  };

  return (
    <>
      <IconButton
        icon="menu"
        label={t('header.menu')}
        className={className}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      />
      <Sheet open={open} onOpenChange={setOpen} title={t('header.menu')}>
        <nav aria-label={t('nav.main')} className="grid gap-1">
          {(['films', 'cinemas'] as const).map((page) => (
            <Link
              key={page}
              to={`/${lang}/${page}`}
              onClick={close}
              className="flex min-h-13 items-center justify-between rounded-control px-3 text-lg leading-none font-medium text-text no-underline hover:bg-hover"
            >
              {t(`nav.${page}`)}
              <Icon name="chevron-end" />
            </Link>
          ))}
        </nav>
        <div className="grid gap-2 border-t border-border pt-4">
          <span className="text-small font-medium">{t('header.language')}</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('header.language')}>
            {LANGUAGES.map((l) => (
              <Chip
                key={l}
                lang={l}
                pressed={l === lang}
                onClick={() => {
                  if (l !== lang) switchLanguage(l);
                }}
              >
                {languageName(l)}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid justify-items-start gap-2 border-t border-border pt-4">
          <span className="text-small font-medium">{t('header.theme')}</span>
          <SegmentedControl
            label={t('header.theme')}
            value={theme}
            onValueChange={setTheme}
            items={[
              { value: 'dark', label: t('theme.dark') },
              { value: 'light', label: t('theme.light') },
            ]}
          />
        </div>
        <div className="border-t border-border pt-4">
          <Button
            variant="primary"
            block
            aria-haspopup="dialog"
            onClick={() => {
              close();
              auth.open('signIn');
            }}
          >
            {t('header.signIn')}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
