import {
  updateCinemaPrices,
  type FilmFormat,
  type PriceList as PriceListData,
  type SeatType,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { cx } from '../../../components/cx';
import { FieldError, inputClass } from '../../../components/Field';
import { useToast } from '../../../components/toastContext';
import { apiRequest } from '../../../lib/api';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { wholeBetween } from '../form';
import { useAdminT } from '../i18n';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';
import { cinemaPricesQuery, refreshCinemas } from './queries';

const SEAT_TYPES: readonly SeatType[] = ['standard', 'couple'];
const priceRule = wholeBetween(1, 9999, 'cinema.error.price');
const keyOf = (format: FilmFormat, seatType: SeatType) => `${format}|${seatType}`;

/** AD-05: a whole-dinar price for each format of the cinema's screens and each seat type. */
export function PriceList({ cinemaId }: { cinemaId: string }) {
  const { t } = useAdminT();
  const prices = useQuery(cinemaPricesQuery(cinemaId));
  return (
    <Panel title={t('cinema.prices')} note={t('cinema.pricesNote')} flush>
      <Loaded
        query={prices}
        isEmpty={(list) => list.formats.length === 0}
        empty={t('cinema.noPrices')}
        flush
      >
        {(list) => <PriceForm key={prices.dataUpdatedAt} cinemaId={cinemaId} list={list} />}
      </Loaded>
    </Panel>
  );
}

function PriceForm({ cinemaId, list }: { cinemaId: string; list: PriceListData }) {
  const { t } = useAdminT();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(list.prices.map((p) => [keyOf(p.format, p.seatType), String(p.priceTnd)])),
  );
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const wrong = (key: string) => priceRule(values[key] ?? '') !== null;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const keys = list.formats.flatMap((format) =>
          SEAT_TYPES.map((type) => keyOf(format, type)),
        );
        const found = Object.fromEntries(keys.map((key) => [key, wrong(key)]));
        setErrors(found);
        const first = keys.find((key) => found[key]);
        if (first) {
          formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
          return;
        }
        alert.clear();
        setBusy(true);
        apiRequest(updateCinemaPrices, {
          params: { id: cinemaId },
          body: {
            prices: list.formats.flatMap((format) =>
              SEAT_TYPES.map((seatType) => ({
                format,
                seatType,
                priceTnd: Number(values[keyOf(format, seatType)]),
              })),
            ),
          },
        })
          .then(
            async () => {
              await refreshCinemas(queryClient);
              toast(t('cinema.pricesSaved'), { tone: 'success' });
            },
            (error: unknown) => {
              alert.show(t(failure(error, {}), { ns: 'translation' }));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node && <div className="px-5 pb-2 sm:px-6">{alert.node}</div>}
      <div className={tableScrollClass}>
        <table className={cx(tableClass, 'min-w-120')}>
          <thead>
            <tr>
              <th scope="col" className={cx(headCellClass, 'ps-5 sm:ps-6')}>
                {t('cinema.col.format')}
              </th>
              {SEAT_TYPES.map((type) => (
                <th key={type} scope="col" className={headCellClass}>
                  {t(`cinema.col.${type}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.formats.map((format) => (
              <tr key={format}>
                <th scope="row" className={cx(cellClass, 'ps-5 font-semibold sm:ps-6')}>
                  {format}
                </th>
                {SEAT_TYPES.map((type) => {
                  const key = keyOf(format, type);
                  const errorId = `price-${key}-error`;
                  return (
                    <td key={type} className={cellClass}>
                      <label className="flex items-center gap-2">
                        <span className="block w-24 shrink-0">
                          <input
                            name={key}
                            inputMode="numeric"
                            autoComplete="off"
                            dir="ltr"
                            aria-label={t('cinema.priceLabel', {
                              format,
                              type: t(`cinema.col.${type}`),
                            })}
                            aria-invalid={errors[key] ? true : undefined}
                            aria-describedby={errors[key] ? errorId : undefined}
                            value={values[key] ?? ''}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              setValues((current) => ({ ...current, [key]: value }));
                              if (errors[key])
                                setErrors((current) => ({
                                  ...current,
                                  [key]: priceRule(value) !== null,
                                }));
                            }}
                            className={cx(inputClass, 'h-10 text-end tabular-nums')}
                          />
                        </span>
                        <span className="text-muted">{t('unit.tnd')}</span>
                      </label>
                      {errors[key] && (
                        <div className="mt-1.5">
                          <FieldError id={errorId}>{t('cinema.error.price')}</FieldError>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end border-t border-border px-5 py-4 sm:px-6">
        <Button type="submit" variant="secondary" loading={busy}>
          {t('cinema.savePrices')}
        </Button>
      </div>
    </form>
  );
}
