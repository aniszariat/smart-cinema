import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';

import { qrReader, type QrReader } from './detector';

/**
 * Why the camera isn't showing, or that it is: `blocked` (camera permission refused), `missing`
 * (no camera), `insecure` (browsers open the camera only on https and localhost), `failed`
 * (another app holds it, or the decoder didn't download).
 */
export type CameraState = 'starting' | 'running' | 'blocked' | 'missing' | 'insecure' | 'failed';

/** About seven frames a second: quick at the door, light on a phone's battery. */
const FRAME_INTERVAL_MS = 150;

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** Whether the page is on screen: the camera turns off while the phone shows something else. */
function usePageVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    () => true,
  );
}

function stateOf(error: unknown): CameraState {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'blocked';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  return 'failed';
}

function stop(stream: MediaStream | undefined) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

/**
 * Shows the back camera in the returned `video` element and reads QR codes from it while the
 * component is mounted and the page is visible. Each code read is passed to `onCode`, frame after
 * frame while it stays in view: the caller decides what to ignore.
 */
export function useQrCamera(onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>('starting');
  const [attempt, setAttempt] = useState(0);
  const visible = usePageVisible();
  const found = useEffectEvent(onCode);

  useEffect(() => {
    const element = video.current;
    if (!visible || !element) return;
    let stopped = false;
    /** Read after each wait: the screen may have changed meanwhile. */
    const ended = () => stopped;
    let stream: MediaStream | undefined;
    let timer: number | undefined;

    const scan = (reader: QrReader) => {
      const frame = async () => {
        if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const code = await reader.read(element).catch(() => null);
          if (ended()) return;
          if (code) found(code);
        }
        timer = window.setTimeout(() => void frame(), FRAME_INTERVAL_MS);
      };
      void frame();
    };

    const start = async (): Promise<CameraState | null> => {
      if (!window.isSecureContext) return 'insecure';
      // Missing where the camera can't be used at all, such as an http:// page.
      const devices = navigator.mediaDevices as MediaDevices | undefined;
      if (typeof devices?.getUserMedia !== 'function') return 'missing';
      try {
        stream = await devices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (error) {
        return stateOf(error);
      }
      if (ended()) {
        // The screen changed while the browser was asking: let go of the camera at once.
        stop(stream);
        return null;
      }
      element.srcObject = stream;
      await element.play().catch(() => undefined);
      try {
        const reader = await qrReader();
        if (ended()) return null;
        scan(reader);
        return 'running';
      } catch {
        return 'failed';
      }
    };

    void start().then((next) => {
      if (!ended() && next) setState(next);
    });

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stop(stream);
      element.srcObject = null;
    };
  }, [visible, attempt]);

  return {
    video,
    state,
    /** Asks for the camera again, after the person changed the permission. */
    retry: () => {
      setState('starting');
      setAttempt((n) => n + 1);
    },
  };
}
