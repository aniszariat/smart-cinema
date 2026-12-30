import { useLocale } from '../../app/language';

/** The back office's address in the page language: `/fr/admin`, then `/fr/admin/cinemas` … */
export function useAdminPath(): (path?: string) => string {
  const lang = useLocale();
  return (path) => (path ? `/${lang}/admin/${path}` : `/${lang}/admin`);
}
