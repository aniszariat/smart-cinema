import type { City } from '@smart-cinema/shared';

import { Checkbox, SelectField, TextField } from '../../../components/Field';
import { cx } from '../../../components/cx';
import type { useForm } from '../../auth/useForm';
import { errorText } from '../form';
import { useAdminT } from '../i18n';
import type { CinemaKey } from './cinemaForm';

type CinemaForm = ReturnType<typeof useForm<CinemaKey>>;

/** The fields of a cinema (docs/01 AD-01), for the cinema page and the "Add a cinema" panel. */
export function CinemaFields({
  form,
  cities,
  className,
}: {
  form: CinemaForm;
  cities: readonly City[];
  className?: string;
}) {
  const { t } = useAdminT();
  const text = (key: CinemaKey) => {
    const { error, ...field } = form.field(key);
    return {
      ...field,
      value: String(form.values[key]),
      error: errorText(t, error),
      onChange: (event: { currentTarget: { value: string } }) => {
        form.set(key, event.currentTarget.value);
      },
    };
  };
  const city = form.field('citySlug');
  return (
    <div className={cx('grid gap-4', className)}>
      <TextField
        label={t('cinema.field.name')}
        autoComplete="off"
        maxLength={80}
        {...text('name')}
      />
      <SelectField
        label={t('cinema.field.city')}
        name={city.name}
        value={String(form.values.citySlug)}
        error={errorText(t, city.error)}
        onChange={(event) => {
          form.set('citySlug', event.currentTarget.value);
        }}
      >
        <option value="" disabled>
          {t('cinema.field.cityPick')}
        </option>
        {cities.map((option) => (
          <option key={option.slug} value={option.slug}>
            {option.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('cinema.field.phone')}
        type="tel"
        dir="ltr"
        autoComplete="off"
        maxLength={30}
        {...text('phone')}
      />
      <TextField
        label={t('cinema.field.address')}
        autoComplete="off"
        maxLength={200}
        {...text('address')}
      />
      <TextField
        label={t('cinema.field.latitude')}
        dir="ltr"
        inputMode="decimal"
        autoComplete="off"
        {...text('latitude')}
      />
      <TextField
        label={t('cinema.field.longitude')}
        dir="ltr"
        inputMode="decimal"
        autoComplete="off"
        {...text('longitude')}
      />
      <TextField
        label={t('cinema.field.preshow')}
        hint={t('cinema.field.preshowHint')}
        inputMode="numeric"
        autoComplete="off"
        {...text('preshowMinutes')}
      />
      <TextField
        label={t('cinema.field.cleaning')}
        hint={t('cinema.field.cleaningHint')}
        inputMode="numeric"
        autoComplete="off"
        {...text('cleaningMinutes')}
      />
      <Checkbox
        name="isActive"
        label={t('cinema.field.active')}
        checked={form.values.isActive === true}
        onChange={(event) => {
          form.set('isActive', event.currentTarget.checked);
        }}
        className="self-center"
      />
    </div>
  );
}
