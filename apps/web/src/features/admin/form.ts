/**
 * Field rules of the back-office forms, for `useForm` (features/auth): each returns the admin
 * translation key of its error, or null when the value is fine.
 */
import type { Rule } from '../auth/formRules';

const text = (value: string | boolean) => (typeof value === 'string' ? value.trim() : '');

/** A number typed with a comma or a point; NaN when it isn't one. */
export function parseDecimal(value: string): number {
  const trimmed = value.trim().replace(',', '.');
  return trimmed === '' ? Number.NaN : Number(trimmed);
}

export const required: Rule = (value) => (text(value) ? null : 'form.required');

/** Filled in, and at most `max` characters. */
export const requiredText =
  (max: number): Rule =>
  (value) =>
    required(value) ?? (text(value).length <= max ? null : `form.tooLong|${String(max)}`);

/** A number from `min` to `max`, with `error` as the message. */
export const decimalBetween =
  (min: number, max: number, error: string): Rule =>
  (value) => {
    const number = parseDecimal(text(value));
    return Number.isFinite(number) && number >= min && number <= max ? null : error;
  };

/** A whole number from `min` to `max`, with `error` as the message. */
export const wholeBetween =
  (min: number, max: number, error: string): Rule =>
  (value) => {
    const number = parseDecimal(text(value));
    return Number.isInteger(number) && number >= min && number <= max ? null : error;
  };

/** The text of an error from a rule: some carry a value after `|`, such as a length. */
export function errorText(
  t: (key: string, options: Record<string, unknown>) => string,
  error: string | undefined,
): string | undefined {
  if (error === undefined) return undefined;
  const [key = '', max] = error.split('|');
  return t(key, { max });
}
