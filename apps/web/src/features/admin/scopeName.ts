import { useQuery } from '@tanstack/react-query';

import { useLocale } from '../../app/language';
import { useAdminT } from './i18n';
import { adminCinemasQuery } from './queries';
import { useAdminScope } from './scope';

/** What the pages show, for their context line: "All cinemas", or the cinema's name. */
export function useScopeName(): string {
  const { t } = useAdminT();
  const lang = useLocale();
  const { isSuper, user, cinemaId } = useAdminScope();
  const cinemas = useQuery({ ...adminCinemasQuery(lang), enabled: isSuper && !!cinemaId }).data
    ?.cinemas;
  if (!isSuper) return user.cinema?.name ?? '';
  if (!cinemaId) return t('topbar.allCinemas');
  return cinemas?.find((cinema) => cinema.id === cinemaId)?.name ?? '…';
}
