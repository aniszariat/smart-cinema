import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation();
  const { lang } = useParams();

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-prose">
        <h1 className="text-h1">{t('notFound.title')}</h1>
        <p className="mt-2 text-muted">{t('notFound.body')}</p>
        <Link to={`/${lang ?? ''}`} className="mt-4 inline-block text-link">
          {t('notFound.home')}
        </Link>
      </div>
    </section>
  );
}
