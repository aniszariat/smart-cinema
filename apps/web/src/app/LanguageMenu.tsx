import { useTranslation } from 'react-i18next';

import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '../components/Menu';
import { LANGUAGES, languageName, useLocale, useSwitchLanguage } from './language';

/** Header language menu (from 768 px; the phone menu has the same choices as chips). */
export function LanguageMenu({ className }: { className?: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const switchLanguage = useSwitchLanguage();
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={className}
          aria-label={t('header.languageCurrent', { name: languageName(lang) })}
        >
          <Icon name="globe" />
          <span>{lang.toUpperCase()}</span>
          <Icon name="chevron-down" size={16} />
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup
          value={lang}
          onValueChange={(value) => {
            const next = LANGUAGES.find((l) => l === value);
            if (next && next !== lang) switchLanguage(next);
          }}
        >
          {LANGUAGES.map((l) => (
            <MenuRadioItem key={l} value={l} lang={l}>
              <span dir="auto">{languageName(l)}</span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
