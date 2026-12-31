import { forgotPassword, type Locale } from '@smart-cinema/shared';

import { apiRequest } from '../../lib/api';

/** Asks for a password reset link; the answer is the same whether or not the email has an account. */
export function sendResetLink(address: string, lang: Locale): Promise<void> {
  return apiRequest(forgotPassword, { body: { email: address }, language: lang, auth: false });
}
