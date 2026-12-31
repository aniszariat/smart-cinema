import { CHECK_IN_CLOSES_MINUTES_AFTER, CHECK_IN_OPENS_MINUTES_BEFORE } from '@smart-cinema/shared';
import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { Icon, type IconName } from '../../components/Icon';
import { Spinner } from '../../components/Spinner';
import { useQrCamera, type CameraState } from './camera';
import { useScannerT } from './i18n';

const PROBLEM_ICON: Record<Exclude<CameraState, 'starting' | 'running'>, IconName> = {
  blocked: 'lock',
  missing: 'eye-off',
  insecure: 'lock',
  failed: 'alert',
};

/** The four corners of the viewfinder, drawn with logical sides so they mirror with the page. */
const CORNERS = [
  'top-0 start-0 border-s-4 border-t-4 rounded-ss-sheet',
  'top-0 end-0 border-e-4 border-t-4 rounded-se-sheet',
  'bottom-0 start-0 border-s-4 border-b-4 rounded-es-sheet',
  'bottom-0 end-0 border-e-4 border-b-4 rounded-ee-sheet',
];

/**
 * The camera, always dark whatever the theme (the approved D3 scanner): the back camera fills the
 * area, a square shows where to hold the ticket, and a line sweeps it while the camera reads.
 * When the camera can't open, the reason takes its place, with "Try again" when it may help.
 */
export function CameraView({
  onCode,
  checking,
}: {
  onCode: (code: string) => void;
  /** A code was read and its answer is on the way. */
  checking: boolean;
}) {
  const { t } = useScannerT();
  const { video, state, retry } = useQrCamera(onCode);
  const running = state === 'running';
  const problem = state !== 'starting' && state !== 'running' ? state : null;

  return (
    <section
      aria-label={t('camera.label')}
      className="relative isolate flex min-h-[27.5rem] flex-1 flex-col items-center justify-center gap-5 overflow-hidden bg-[radial-gradient(120%_80%_at_50%_45%,#2a2326_0%,#120d0f_70%)] p-6 text-center text-white"
    >
      <video
        ref={video}
        aria-hidden="true"
        muted
        playsInline
        className={cx('absolute inset-0 -z-10 size-full object-cover', !running && 'invisible')}
      />
      {problem ? (
        <div className="grid max-w-sm justify-items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-white/12">
            <Icon name={PROBLEM_ICON[problem]} />
          </span>
          <h2 className="text-h3">{t(`camera.${problem}.title`)}</h2>
          <p className="text-white/80">{t(`camera.${problem}.body`)}</p>
          {problem !== 'insecure' && (
            <Button variant="on-media" onClick={retry} className="mt-1">
              {t('camera.retry')}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div
            className={cx(
              'relative size-65 rounded-sheet',
              running && 'shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)]',
            )}
          >
            {CORNERS.map((corner) => (
              <span
                key={corner}
                aria-hidden="true"
                className={cx('absolute size-11 border-white', corner)}
              />
            ))}
            {running && !checking && (
              <span
                aria-hidden="true"
                className="absolute inset-x-4.5 top-3.5 h-0.5 animate-scan-sweep rounded-full bg-brand shadow-[0_0_12px_var(--color-brand)]"
              />
            )}
            {checking && (
              // Shown only if the answer takes more than a moment, so a quick one doesn't flicker.
              <p
                role="status"
                className="absolute inset-0 grid animate-[fade-in_200ms_ease-out_150ms_both] place-content-center justify-items-center gap-3 rounded-sheet bg-black/55 font-medium"
              >
                <Spinner size={28} />
                {t('camera.checking')}
              </p>
            )}
          </div>
          {/*
            On a dark backing, as the camera's picture behind can be anything; positioned, so the
            viewfinder's shade doesn't cover it.
          */}
          <div className="relative grid max-w-80 gap-2 rounded-card bg-black/75 px-4 py-3">
            <p className="font-medium">{running ? t('camera.aim') : t('camera.starting')}</p>
            <p className="text-small text-white/85">
              {t('camera.window', {
                before: CHECK_IN_OPENS_MINUTES_BEFORE,
                after: CHECK_IN_CLOSES_MINUTES_AFTER,
              })}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
