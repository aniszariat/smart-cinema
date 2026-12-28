import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Logo } from '../components/Logo';
import { LANGUAGES, languageName, useLocale, useSwitchLanguage } from './language';

const footerLink =
  'inline-flex min-h-10 cursor-pointer items-center text-text no-underline hover:text-link';

export function Footer() {
  const { t } = useTranslation();
  const lang = useLocale();
  const switchLanguage = useSwitchLanguage();
  return (
    <footer className="mt-18 border-t border-border pt-8 pb-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Link to={`/${lang}`} aria-label={t('app.name')} className="no-underline">
              <Logo />
            </Link>
            <p className="mt-3 max-w-[52ch] text-small text-muted">{t('footer.demo')}</p>
          </div>
          <nav aria-labelledby="footer-explore" className="grid content-start justify-items-start">
            <h2 id="footer-explore" className="mb-2 font-body text-small font-semibold text-muted">
              {t('footer.explore')}
            </h2>
            <Link to={`/${lang}/films`} className={footerLink}>
              {t('nav.films')}
            </Link>
            <Link to={`/${lang}/cinemas`} className={footerLink}>
              {t('nav.cinemas')}
            </Link>
          </nav>
          <div className="grid content-start justify-items-start">
            <h2 className="mb-2 font-body text-small font-semibold text-muted">
              {t('header.language')}
            </h2>
            {LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                aria-pressed={l === lang}
                className={`${footerLink} aria-pressed:font-semibold`}
                onClick={() => {
                  if (l !== lang) switchLanguage(l);
                }}
              >
                {languageName(l)}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-6 border-t border-border pt-4 text-small text-muted">
          {t('footer.copyright', { year: new Date().getFullYear() })}
        </p>
      </div>
    </footer>
  );
}
