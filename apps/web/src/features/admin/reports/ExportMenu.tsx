import { useState } from 'react';

import { useLocale } from '../../../app/language';
import { buttonClass } from '../../../components/buttonClass';
import { Icon } from '../../../components/Icon';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/Menu';
import { useToast } from '../../../components/toastContext';
import { useAdminT } from '../i18n';
import { CSV_REPORTS, downloadReport, type CsvReport, type ReportFilter } from './queries';

/** "Export CSV": each report of the page as a file, with the filters shown (RP-05). */
export function ExportMenu({ filter }: { filter: ReportFilter }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const toast = useToast();
  const [busy, setBusy] = useState<CsvReport | null>(null);

  const download = async (report: CsvReport) => {
    setBusy(report);
    try {
      await downloadReport(report, filter, lang);
    } catch {
      toast(t('reports.exportFailed'), { tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Menu>
      <MenuTrigger className={buttonClass({ variant: 'primary' })} aria-busy={busy !== null}>
        <Icon name="download" />
        {t('reports.export')}
        <Icon name="chevron-down" size={18} />
      </MenuTrigger>
      <MenuContent>
        {CSV_REPORTS.map((report) => (
          <MenuItem
            key={report}
            disabled={busy !== null}
            onSelect={() => {
              void download(report);
            }}
          >
            {t(`reports.csv.${report}`)}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
