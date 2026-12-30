import { Icon } from '../../../components/Icon';
import { useAdminT } from '../i18n';

/** "Active" with a tick, or a muted "Inactive": never colour alone. */
export function ActiveStatus({
  active,
  off = 'status.inactive',
}: {
  active: boolean;
  off?: string;
}) {
  const { t } = useAdminT();
  return active ? (
    <span className="inline-flex items-center gap-1.5 text-success">
      <Icon name="check" size={16} />
      <span className="text-text">{t('status.active')}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-muted">
      <Icon name="minus" size={16} />
      {t(off)}
    </span>
  );
}
