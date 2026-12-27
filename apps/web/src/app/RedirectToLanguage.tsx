import { Navigate } from 'react-router';

import { detectLanguage } from './language';

/** `/` goes to the browser's language when supported, otherwise French (docs/02 §8.1). */
export function RedirectToLanguage() {
  return <Navigate to={`/${detectLanguage()}`} replace />;
}
