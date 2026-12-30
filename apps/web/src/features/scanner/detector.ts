/**
 * Reads QR codes from camera frames (docs/02 §2, the camera QR library chosen in phase F3).
 * Browsers whose Barcode Detection API reads QR codes (Chrome and Edge on Android, macOS and
 * ChromeOS) use it. The others (Safari, Firefox, Chrome and Edge on Windows) get
 * `barcode-detector`: the same API on ZXing compiled to WebAssembly. Its decoder file is served with
 * the app instead of from a CDN, and is downloaded only by those browsers.
 */
interface DetectedCode {
  rawValue: string;
}

interface Detector {
  detect(source: HTMLVideoElement): Promise<DetectedCode[]>;
}

interface DetectorClass {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<readonly string[]>;
}

export interface QrReader {
  /** The text of the first QR code in the frame, or null when there is none. */
  read(source: HTMLVideoElement): Promise<string | null>;
}

async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native) return null;
  try {
    const formats = await Native.getSupportedFormats();
    return formats.includes('qr_code') ? new Native({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

async function wasmDetector(): Promise<Detector> {
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  // Loads the decoder now from this site, so the first frame doesn't wait for it.
  await prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? wasmUrl : prefix + path,
    },
    fireImmediately: true,
  });
  return new BarcodeDetector({ formats: ['qr_code'] });
}

let shared: Promise<QrReader> | undefined;

/** The page's QR reader, made once. A failure (the decoder didn't download) is tried again later. */
export function qrReader(): Promise<QrReader> {
  shared ??= (async (): Promise<QrReader> => {
    const detector = (await nativeDetector()) ?? (await wasmDetector());
    return {
      async read(source: HTMLVideoElement) {
        const [first] = await detector.detect(source);
        return first?.rawValue ?? null;
      },
    };
  })().catch((error: unknown) => {
    shared = undefined;
    throw error;
  });
  return shared;
}
