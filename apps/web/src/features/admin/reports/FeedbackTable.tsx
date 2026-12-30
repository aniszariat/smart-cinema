import { feedbackReasonSchema, type FeedbackReport } from '@smart-cinema/shared';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { formatNumber } from '../../../lib/format';
import { formatScore } from '../format';
import { useAdminT } from '../i18n';
import {
  cellClass,
  headCellClass,
  numberCellClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';
import { COMPLAINTS_HIGHLIGHTED } from './rules';

/** RP-04: per screen, the reviews, their average score and the complaints by reason. */
export function FeedbackTable({ report }: { report: FeedbackReport }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const reasons = feedbackReasonSchema.options;
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-245 tabular-nums')}>
        <thead>
          <tr>
            <th scope="col" className={cx(headCellClass, 'w-[22%]')}>
              {t('reports.col.screen')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.reviews')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.score')}
            </th>
            {reasons.map((reason) => (
              <th key={reason} scope="col" className={numberHeadClass}>
                {t(`feedback.reason.${reason}`, { ns: 'translation' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.byScreen.map((row) => (
            <tr key={row.screen.id}>
              <th scope="row" className={cx(cellClass, 'font-medium')}>
                {row.cinema.name} · {row.screen.name}
              </th>
              <td className={numberCellClass}>{formatNumber(row.reviews, lang)}</td>
              <td className={numberCellClass}>{formatScore(row.average, lang)}</td>
              {reasons.map((reason) => {
                const count = row.reasons[reason];
                return (
                  <td
                    key={reason}
                    className={cx(
                      numberCellClass,
                      count >= COMPLAINTS_HIGHLIGHTED && 'bg-brand/28 font-semibold',
                    )}
                  >
                    {formatNumber(count, lang)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
