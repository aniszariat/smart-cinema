import { useRef, useState } from 'react';

import { Alert } from '../../components/Alert';
import { ApiError } from '../../lib/api';

/** The server's refusal above a form, focused so screen readers read it at once. */
export function useFormAlert() {
  const [message, setMessage] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const show = (text: string) => {
    setMessage(text);
    requestAnimationFrame(() => ref.current?.focus());
  };
  const node = message && (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <Alert tone="danger" role="alert">
        {message}
      </Alert>
    </div>
  );
  return {
    show,
    clear: () => {
      setMessage(null);
    },
    node,
  };
}

/** The translation key for a refusal: the known error codes' own, else the generic one. */
export function failure(error: unknown, known: Partial<Record<string, string>>): string {
  if (error instanceof ApiError) return known[error.code] ?? 'auth.error.generic';
  return 'auth.error.generic';
}
