/**
 * The back office's translations: their own namespace, `admin`, loaded with the back office's code
 * so customers never download them (docs/02 §8.2). Every language is registered at once: the
 * strings are small next to the pages, and a language switch needs no request.
 */
import { useTranslation } from 'react-i18next';

import i18n from '../../i18n';
import ar from '../../i18n/locales/admin/ar.json';
import de from '../../i18n/locales/admin/de.json';
import en from '../../i18n/locales/admin/en.json';
import fr from '../../i18n/locales/admin/fr.json';

export const ADMIN_NS = 'admin';

for (const [lang, bundle] of Object.entries({ fr, ar, en, de })) {
  i18n.addResourceBundle(lang, ADMIN_NS, bundle, true, true);
}

/** `t` for the back office's strings; `{ ns: 'translation' }` reaches the site's. */
export function useAdminT() {
  return useTranslation(ADMIN_NS);
}
