import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { formatNumber } from '../../../lib/format';
import { useAdminT } from '../i18n';

/**
 * The footer of a long list: "Films 1–20 of 24" and Previous / Next. The disabled buttons keep their
 * labels, so the edges of the list read as such.
 */
export function Pagination({
  page,
  pageSize,
  total,
  label,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** The translation key of the range, given `from`, `to` and `total`. */
  label: string;
  onPage: (page: number) => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav
      aria-label={t('pager.label')}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-small text-muted"
    >
      <p>
        {t(label, {
          from: formatNumber(from, lang),
          to: formatNumber(to, lang),
          total: formatNumber(total, lang),
        })}
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={page <= 1}
          onClick={() => {
            onPage(page - 1);
          }}
        >
          {t('pager.previous')}
        </Button>
        <Button
          size="sm"
          disabled={to >= total}
          onClick={() => {
            onPage(page + 1);
          }}
        >
          {t('pager.next')}
        </Button>
      </div>
    </nav>
  );
}
