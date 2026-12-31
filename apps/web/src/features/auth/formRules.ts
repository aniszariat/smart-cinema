import { emailSchema, passwordSchema, personNameSchema } from '@smart-cinema/shared';

/** Returns the translation key of the field's error, or null when the value is fine. */
export type Rule = (value: string | boolean) => string | null;

const text = (value: string | boolean) => (typeof value === 'string' ? value : '');

export const required: Rule = (value) => (text(value).trim() ? null : 'auth.error.required');

export const email: Rule = (value) =>
  required(value) ?? (emailSchema.safeParse(text(value)).success ? null : 'auth.error.email');

export const newPassword: Rule = (value) =>
  (text(value) ? null : 'auth.error.required') ??
  (passwordSchema.safeParse(text(value)).success ? null : 'auth.error.password');

export const currentPassword: Rule = (value) => (text(value) ? null : 'auth.error.required');

export const personName: Rule = (value) =>
  required(value) ?? (personNameSchema.safeParse(text(value)).success ? null : 'auth.error.name');

export const accepted: Rule = (value) => (value === true ? null : 'auth.error.terms');
