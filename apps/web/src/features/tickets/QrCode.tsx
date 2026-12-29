import QRCode from 'qrcode';
import { useMemo } from 'react';

import { cx } from '../../components/cx';

/**
 * The ticket's QR code (docs/02 §2): the booking's secret ticket code, drawn as SVG squares. Always
 * black on white, whatever the theme, so door scanners read it.
 */
export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { size, path } = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y += 1) {
      for (let x = 0; x < modules.size; x += 1) {
        if (modules.get(y, x)) d += `M${String(x)} ${String(y)}h1v1h-1z`;
      }
    }
    return { size: modules.size, path: d };
  }, [value]);
  // A quiet zone of 2 modules on every side.
  return (
    <svg
      viewBox={`-2 -2 ${String(size + 4)} ${String(size + 4)}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={cx('block bg-white', className)}
    >
      <path fill="#000" d={path} />
    </svg>
  );
}
