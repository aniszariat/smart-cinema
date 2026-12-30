/**
 * The scanner's translations: their own small namespace, `scanner`, loaded with the scanner's code,
 * so door staff phones don't download the back office's strings (docs/02 §8.2).
 */
import { useTranslation } from 'react-i18next';

import i18n from '../../i18n';
import ar from '../../i18n/locales/scanner/ar.json';
import de from '../../i18n/locales/scanner/de.json';
import en from '../../i18n/locales/scanner/en.json';
import fr from '../../i18n/locales/scanner/fr.json';

export const SCANNER_NS = 'scanner';

for (const [lang, bundle] of Object.entries({ fr, ar, en, de })) {
  i18n.addResourceBundle(lang, SCANNER_NS, bundle, true, true);
}

/** `t` for the scanner's strings; `{ ns: 'translation' }` reaches the site's. */
export function useScannerT() {
  return useTranslation(SCANNER_NS);
}
