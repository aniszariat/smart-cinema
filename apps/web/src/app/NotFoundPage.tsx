import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation();
  const { lang } = useParams();

  return (
    <section className="max-w-prose">
      <h1 className="text-3xl font-semibold">{t('notFound.title')}</h1>
      <p className="mt-2 text-muted">{t('notFound.body')}</p>
      <Link to={`/${lang ?? ''}`} className="mt-4 inline-block text-link">
        {t('notFound.home')}
      </Link>
    </section>
  );
}
