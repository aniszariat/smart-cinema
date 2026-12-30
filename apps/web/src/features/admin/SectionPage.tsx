import { useAdminT } from './i18n';
import { AdminPage } from './shell/AdminPage';

/** A section whose screens arrive later in phase F3: its heading, so the menu already leads there. */
export function SectionPage({ title }: { title: string }) {
  const { t } = useAdminT();
  return <AdminPage title={t(title)} />;
}
