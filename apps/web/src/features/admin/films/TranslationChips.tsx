import { LOCALES, type TranslationsDone } from '@smart-cinema/shared';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { useAdminT } from '../i18n';
import { missingLanguages } from './languages';

/**
 * FR AR EN DE, each solid when the language has its title and synopsis, dashed when it hasn't.
 * Screen readers hear one sentence instead.
 */
export function TranslationChips({ done }: { done: TranslationsDone }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const complete = LOCALES.every((l) => done[l]);
  return (
    <span className="inline-flex">
      <span aria-hidden="true" className="flex gap-1">
        {LOCALES.map((l) => (
          <span
            key={l}
            className={cx(
              'inline-block min-w-7 rounded-sm border px-1 text-center text-caption font-semibold',
              done[l] ? 'border-border-strong' : 'border-dashed border-warning text-warning',
            )}
          >
            {l.toUpperCase()}
          </span>
        ))}
      </span>
      <span className="sr-only">
        {complete
          ? t('films.allTexts')
          : t('films.missingTexts', { languages: missingLanguages(done, lang) })}
      </span>
    </span>
  );
}
