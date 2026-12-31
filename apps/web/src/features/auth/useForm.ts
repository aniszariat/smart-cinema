import { useState, type FocusEvent, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';

import type { Rule } from './formRules';

type Values<K extends string> = Record<K, string | boolean>;

/**
 * A form checked field by field: an error shows when the visitor leaves a field they filled in, clears
 * as soon as the value is fixed, and on submit every field is checked and the first wrong one gets
 * focus. Inputs need a `name` equal to their key.
 */
export function useForm<K extends string>(rules: Record<K, Rule>, initial: Values<K>) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({});
  const keys = Object.keys(rules) as K[];

  const check = (key: K, value: string | boolean) => rules[key](value) ?? undefined;

  const field = (key: K) => ({
    name: key,
    error: errors[key],
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const value = input.type === 'checkbox' ? input.checked : input.value;
      // Passing through an empty field says nothing yet; submitting does.
      if (value !== initial[key])
        setErrors((current) => ({ ...current, [key]: check(key, value) }));
    },
  });

  const set = (key: K, value: string | boolean) => {
    setValues((current) => ({ ...current, [key]: value }));
    // Once shown, an error follows the value: it goes away as soon as the value is right.
    if (errors[key]) setErrors((current) => ({ ...current, [key]: check(key, value) }));
  };

  /** Checks every field; returns the values when all are right. */
  const submit = (event: SyntheticEvent<HTMLFormElement>): Values<K> | null => {
    event.preventDefault();
    const form = event.currentTarget;
    const found = Object.fromEntries(keys.map((key) => [key, check(key, values[key])])) as Partial<
      Record<K, string>
    >;
    flushSync(() => {
      setErrors(found);
    });
    const firstWrong = keys.find((key) => found[key]);
    if (firstWrong === undefined) return values;
    const input = form.elements.namedItem(firstWrong);
    if (input instanceof HTMLElement) input.focus();
    return null;
  };

  return { values, set, field, submit };
}
