import { DEFAULT_LOCALE, isLocale } from '@smart-cinema/shared';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { formatNumber } from '../lib/format';
import { cx } from './cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

/** An inline field error: icon and text, never colour alone (docs/06 §3). */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-small text-danger">
      <Icon name="alert" size={16} className="mt-0.5" />
      <span>{children}</span>
    </p>
  );
}

interface FieldIds {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface FieldProps {
  /** Always visible: placeholders are only format hints. */
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (ids: FieldIds) => ReactNode;
}

/** Label, control, hint and error, linked for assistive technology. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-small font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })}
      {hint && (
        <p id={hintId} className="text-small text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

export const inputClass =
  'h-12 w-full rounded-control border border-border-strong bg-surface px-3 text-body text-text placeholder:text-muted aria-invalid:border-danger disabled:opacity-60';

type InputProps = Omit<ComponentProps<'input'>, 'id'>;

interface TextFieldProps extends InputProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Something drawn over the input's inline end, such as a button. */
  end?: ReactNode;
  /** An icon drawn at the input's inline start, such as a magnifier. */
  start?: ReactNode;
}

export function TextField({ label, hint, error, start, end, className, ...props }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(ids) => (
        <div className="relative">
          {start && (
            <span className="pointer-events-none absolute start-3 top-3.5 text-muted">{start}</span>
          )}
          <input
            {...ids}
            className={cx(
              inputClass,
              start !== undefined && 'ps-10.5',
              end !== undefined && 'pe-13',
            )}
            {...props}
          />
          {end && <span className="absolute end-0.5 top-0.5">{end}</span>}
        </div>
      )}
    </Field>
  );
}

interface TextAreaFieldProps extends Omit<
  ComponentProps<'textarea'>,
  'id' | 'value' | 'maxLength'
> {
  label: ReactNode;
  error?: ReactNode;
  value: string;
  /** Shown as "120/1000" under the box. */
  maxLength: number;
}

/** A few lines of free text with a character count, such as a review. */
export function TextAreaField({
  label,
  error,
  value,
  maxLength,
  className,
  ...props
}: TextAreaFieldProps) {
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
  return (
    <Field
      label={label}
      error={error}
      className={className}
      hint={t('field.counter', {
        n: formatNumber(value.length, locale),
        max: formatNumber(maxLength, locale),
      })}
    >
      {(ids) => (
        <textarea
          {...ids}
          value={value}
          maxLength={maxLength}
          className={cx(inputClass, 'h-auto min-h-24 py-2.5 leading-normal')}
          {...props}
        />
      )}
    </Field>
  );
}

type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'end'>;

/** A password with a show / hide button. The browser's password manager fills it as usual. */
export function PasswordField(props: PasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      end={
        <IconButton
          icon={visible ? 'eye-off' : 'eye'}
          label={visible ? t('field.hidePassword') : t('field.showPassword')}
          aria-pressed={visible}
          onClick={() => {
            setVisible((v) => !v);
          }}
        />
      }
    />
  );
}

interface SelectFieldProps extends Omit<ComponentProps<'select'>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

/** A native select: the phone's own picker, fully accessible. */
export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(ids) => (
        <div className="relative">
          <select
            {...ids}
            className={cx(inputClass, 'cursor-pointer appearance-none pe-10')}
            {...props}
          >
            {children}
          </select>
          <Icon
            name="chevron-down"
            className="pointer-events-none absolute end-3 top-3.5 text-muted"
          />
        </div>
      )}
    </Field>
  );
}

interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'id'> {
  label: ReactNode;
  error?: ReactNode;
}

export function Checkbox({ label, error, className, ...props }: CheckboxProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cx('grid gap-1.5', className)}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-[0.9375rem]">
        <input
          id={id}
          type="checkbox"
          aria-describedby={errorId}
          aria-invalid={error ? true : undefined}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
          {...props}
        />
        <span>{label}</span>
      </label>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
