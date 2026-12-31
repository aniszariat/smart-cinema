import {
  createScreen,
  filmFormatSchema,
  updateScreen,
  type AdminScreen,
  type FilmFormat,
  type ScreenInput,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { Dialog } from '../../../components/Dialog';
import { Checkbox, FieldError, TextField } from '../../../components/Field';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { errorText, requiredText } from '../form';
import { useAdminT } from '../i18n';
import { refreshCinemas } from './queries';

const nameRule = requiredText(40);
const FORMATS = filmFormatSchema.options;

/** The server refused the name: another screen of the cinema has it. */
const nameTaken = (error: unknown) =>
  error instanceof ApiError &&
  error.code === 'VALIDATION_FAILED' &&
  JSON.stringify(error.details ?? {}).includes('"path":"name"');

/** AD-02: a screen's name, formats and status. `screen` is undefined to add one. */
export function ScreenDialog({
  cinemaId,
  screen,
  open,
  onOpenChange,
}: {
  cinemaId: string;
  screen: AdminScreen | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useAdminT();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={screen ? t('screen.editTitle', { name: screen.name }) : t('screen.addTitle')}
      description={screen ? t('screen.editLead') : t('screen.addLead')}
    >
      {open && (
        <ScreenForm
          cinemaId={cinemaId}
          screen={screen}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

function ScreenForm({
  cinemaId,
  screen,
  onDone,
}: {
  cinemaId: string;
  screen: AdminScreen | undefined;
  onDone: () => void;
}) {
  const { t } = useAdminT();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const formatsId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const firstFormatRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(screen?.name ?? '');
  const [formats, setFormats] = useState<FilmFormat[]>(screen?.formats ?? ['2D']);
  const [isActive, setActive] = useState(screen?.isActive ?? true);
  const [nameError, setNameError] = useState<string | undefined>();
  const [formatsError, setFormatsError] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form
      noValidate
      className="mt-4 grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const foundName = nameRule(name) ?? undefined;
        setNameError(foundName);
        setFormatsError(formats.length === 0);
        if (foundName) {
          nameRef.current?.focus();
          return;
        }
        if (formats.length === 0) {
          firstFormatRef.current?.focus();
          return;
        }
        alert.clear();
        setBusy(true);
        const body: ScreenInput = {
          name: name.trim(),
          formats: FORMATS.filter((format) => formats.includes(format)),
          isActive,
        };
        const request = screen
          ? apiRequest(updateScreen, { params: { id: cinemaId, screenId: screen.id }, body })
          : apiRequest(createScreen, { params: { id: cinemaId }, body });
        request
          .then(
            async (saved) => {
              await refreshCinemas(queryClient);
              toast(t(screen ? 'screen.saved' : 'screen.added', { name: saved.name }), {
                tone: 'success',
              });
              onDone();
            },
            (error: unknown) => {
              if (nameTaken(error)) {
                setNameError('screen.nameTaken');
                nameRef.current?.focus();
              } else alert.show(t(failure(error, {}), { ns: 'translation' }));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {alert.node}
      <TextField
        ref={nameRef}
        name="name"
        label={t('screen.name')}
        hint={t('screen.nameHint')}
        autoComplete="off"
        maxLength={40}
        value={name}
        error={errorText(t, nameError)}
        onChange={(event) => {
          setName(event.currentTarget.value);
          if (nameError) setNameError(nameRule(event.currentTarget.value) ?? undefined);
        }}
        onBlur={(event) => {
          if (event.currentTarget.value !== (screen?.name ?? ''))
            setNameError(nameRule(event.currentTarget.value) ?? undefined);
        }}
      />
      <fieldset
        className="grid gap-2"
        aria-describedby={formatsError ? `${formatsId}-error` : undefined}
      >
        <legend className="mb-2 text-small font-medium">{t('screen.formats')}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {FORMATS.map((format, index) => (
            <Checkbox
              key={format}
              ref={index === 0 ? firstFormatRef : undefined}
              label={format}
              checked={formats.includes(format)}
              aria-invalid={formatsError || undefined}
              onChange={(event) => {
                const next = event.currentTarget.checked
                  ? [...formats, format]
                  : formats.filter((f) => f !== format);
                setFormats(next);
                if (formatsError) setFormatsError(next.length === 0);
              }}
            />
          ))}
        </div>
        {formatsError && (
          <FieldError id={`${formatsId}-error`}>{t('screen.formatsError')}</FieldError>
        )}
      </fieldset>
      <Checkbox
        label={t('screen.active')}
        checked={isActive}
        onChange={(event) => {
          setActive(event.currentTarget.checked);
        }}
      />
      <div className="mt-1 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {t(screen ? 'screen.save' : 'screen.add')}
        </Button>
      </div>
    </form>
  );
}
