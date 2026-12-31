import { useTranslation } from 'react-i18next';

import { IconButton } from '../components/IconButton';
import { useTheme } from './preferences';

/** Header theme button: shows the theme it switches to. */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [theme, setTheme] = useTheme();
  return (
    <IconButton
      icon={theme === 'dark' ? 'sun' : 'moon'}
      label={theme === 'dark' ? t('header.toLight') : t('header.toDark')}
      className={className}
      onClick={() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
      }}
    />
  );
}
